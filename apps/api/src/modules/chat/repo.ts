import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  ApplicationProposalPayload,
  CardsProposalPayload,
  ChatSend,
  ChatThread,
  Conversation,
  ConversationCreate,
  ConversationUpdate,
  Proposal,
  ReschedulePayload,
  RoadmapProposalPayload,
  TrackProposalPayload,
} from "@pgt/contracts";
import { agentRuns, chatMessages, conversations, proposals } from "../../db/schema.js";
import { istToday, type Clock } from "../tasks/index.js";
import type { createTasksService } from "../tasks/index.js";
import type { createRevisionService } from "../revision/index.js";
import type { createInsightsService } from "../insights/index.js";
import type { createTracksService } from "../tracks/index.js";
import type { createPlanningService } from "../planning/index.js";
import type { createInterviewService, AgentsClient, StreamEvent } from "../interview/index.js";
import { AgentsCapError, AgentsNotConfiguredError } from "../interview/index.js";
import type { Db } from "../tracks/repo.js";

const AGENT_ID = "chat" as const;
const MAX_PROPOSALS_PER_REPLY = 3;
const DEFAULT_TITLE = "New chat";
const HISTORY_LIMIT = 30;
const STREAM_FAILED_TITLE = "The assistant is unavailable";
const CONTEXT_TOPICS_MAX = 240;

const CHAT_TOOLS = {
  propose_roadmap_changes: { kind: "roadmap", schema: RoadmapProposalPayload },
  propose_reschedule: { kind: "reschedule", schema: ReschedulePayload },
  propose_track: { kind: "track", schema: TrackProposalPayload },
  propose_cards: { kind: "cards", schema: CardsProposalPayload },
  propose_application: { kind: "application", schema: ApplicationProposalPayload },
} as const;

const RawProposal = z.object({ tool: z.string(), payload: z.unknown() });

const validChatProposals = (raw: unknown[]) =>
  raw.flatMap((item) => {
    const parsed = RawProposal.safeParse(item);
    if (!parsed.success || !Object.hasOwn(CHAT_TOOLS, parsed.data.tool)) return [];
    const { kind, schema } = CHAT_TOOLS[parsed.data.tool as keyof typeof CHAT_TOOLS];
    const payload = schema.safeParse(parsed.data.payload);
    return payload.success ? [{ kind, payload: payload.data }] : [];
  });

const toProposal = (row: typeof proposals.$inferSelect) => Proposal.parse(row);

export type ChatEvent =
  | { event: "delta"; data: { text: string } }
  | { event: "done"; data: { messageId: string; proposals: Proposal[] } }
  | { event: "error"; data: { title: string } };

type Deps = {
  agents: AgentsClient | undefined;
  interview: Pick<ReturnType<typeof createInterviewService>, "assertUnderCaps">;
  tasks: Pick<ReturnType<typeof createTasksService>, "getToday">;
  revision: Pick<ReturnType<typeof createRevisionService>, "getDue">;
  insights: Pick<ReturnType<typeof createInsightsService>, "getSummary">;
  tracks: Pick<ReturnType<typeof createTracksService>, "listTracks">;
  planning: Pick<ReturnType<typeof createPlanningService>, "getPlan">;
};

const isUuid = (id: string) => z.uuid().safeParse(id).success;

const toConversation = (row: typeof conversations.$inferSelect) => Conversation.parse(row);

export const createChatRepo = (db: Db, clock: Clock, { agents, interview, tasks, revision, insights, tracks, planning }: Deps) => {
  const findConversation = async (userId: string, id: string) => {
    if (!isUuid(id)) return null;
    const [row] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
    return row ?? null;
  };

  const withMyData = async (userId: string, text: string) => {
    const today = istToday(clock);
    const [todayView, due, summary, trackers, plan] = await Promise.all([
      tasks.getToday(userId, today),
      revision.getDue(userId, today),
      insights.getSummary(userId, today),
      tracks.listTracks(userId),
      planning.getPlan(userId),
    ]);
    const context = {
      today,
      tasksToday: todayView.tasks.map(({ id, title, minutes, status }) => ({ id, title, minutes, status })),
      cardsDue: due.due.length,
      streak: summary.streak.current,
      forecast: summary.forecast,
      trackers: trackers.map(({ name, template }) => ({ name, template })),
      roadmap: plan && {
        name: plan.plan.name,
        startDate: plan.plan.startDate,
        phases: plan.phases.map(({ number, name, targets, checkpoint }) => ({ number, name, targets, checkpoint })),
        weeks: plan.weeks.map(({ weekNo, phaseNumber, topics }) => ({ week: weekNo, phase: phaseNumber, topics: topics.slice(0, CONTEXT_TOPICS_MAX) })),
      },
    };
    return `<context>${JSON.stringify(context)}</context>\n${text}`;
  };

  const recordErrorRun = (userId: string) =>
    db.insert(agentRuns).values({ userId, agent: AGENT_ID, tokensIn: 0, tokensOut: 0, status: "error", createdAt: clock.now() });

  const proposalsOf = async (userId: string, conversationId: string) => {
    const rows = await db
      .select()
      .from(proposals)
      .where(and(eq(proposals.sourceConversationId, conversationId), eq(proposals.userId, userId)))
      .orderBy(asc(proposals.createdAt), asc(proposals.id));
    return rows.map(toProposal);
  };

  const storeReply = (userId: string, conversationId: string, text: string, done: Extract<StreamEvent, { type: "done" }>) => {
    const now = clock.now();
    const valid = validChatProposals(done.proposals).slice(0, MAX_PROPOSALS_PER_REPLY);
    return db.transaction(async (tx) => {
      await tx.insert(chatMessages).values({ userId, conversationId, role: "user", text, createdAt: now });
      const [reply] = await tx.insert(chatMessages).values({ userId, conversationId, role: "model", text: done.text, createdAt: now }).returning();
      await tx.insert(agentRuns).values({
        userId,
        agent: AGENT_ID,
        tokensIn: done.usage.tokensIn,
        tokensOut: done.usage.tokensOut,
        model: done.usage.model,
        status: "ok",
        createdAt: now,
      });
      await tx.update(conversations).set({ updatedAt: now }).where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)));
      const stored = valid.length
        ? await tx
            .insert(proposals)
            .values(valid.map(({ kind, payload }, index) => ({ userId, agent: AGENT_ID, sourceConversationId: conversationId, kind, payload, createdAt: new Date(now.getTime() + index) })))
            .returning()
        : [];
      return { reply: reply!, proposals: stored.map(toProposal) };
    });
  };

  return {
    async createConversation(userId: string, input: unknown) {
      const { title, useMyData } = ConversationCreate.parse(input);
      const now = clock.now();
      const [row] = await db
        .insert(conversations)
        .values({ userId, title: title ?? DEFAULT_TITLE, useMyData: useMyData ?? false, createdAt: now, updatedAt: now })
        .returning();
      return toConversation(row!);
    },

    async listConversations(userId: string) {
      const rows = await db.select().from(conversations).where(eq(conversations.userId, userId)).orderBy(desc(conversations.updatedAt), desc(conversations.id));
      return rows.map(toConversation);
    },

    async getThread(userId: string, id: string) {
      const conversation = await findConversation(userId, id);
      if (!conversation) return null;
      const messages = await db
        .select()
        .from(chatMessages)
        .where(and(eq(chatMessages.conversationId, id), eq(chatMessages.userId, userId)))
        .orderBy(asc(chatMessages.seq));
      return ChatThread.parse({ conversation, messages, proposals: await proposalsOf(userId, id) });
    },

    async updateConversation(userId: string, id: string, input: unknown) {
      const changes = ConversationUpdate.parse(input);
      if (!(await findConversation(userId, id))) return null;
      const [row] = await db
        .update(conversations)
        .set({ ...changes, updatedAt: clock.now() })
        .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
        .returning();
      return row ? toConversation(row) : null;
    },

    async deleteConversation(userId: string, id: string) {
      if (!isUuid(id)) return false;
      const rows = await db
        .delete(conversations)
        .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
        .returning({ id: conversations.id });
      return rows.length > 0;
    },

    async sendMessage(userId: string, id: string, input: unknown) {
      const { text } = ChatSend.parse(input);
      const conversation = await findConversation(userId, id);
      if (!conversation) return null;
      if (!agents?.stream) throw new AgentsNotConfiguredError("AI is not configured");
      await interview.assertUnderCaps(userId);
      const recent = await db
        .select()
        .from(chatMessages)
        .where(and(eq(chatMessages.conversationId, id), eq(chatMessages.userId, userId)))
        .orderBy(desc(chatMessages.seq))
        .limit(HISTORY_LIMIT);
      const history = recent.reverse().map(({ role, text: messageText }) => ({ role, text: messageText }));
      const message = conversation.useMyData ? await withMyData(userId, text) : text;
      const stream = agents.stream({ agentId: AGENT_ID, userId, sessionId: id, history, message });

      const first = await stream.next().catch(async (error: unknown) => {
        if (!(error instanceof AgentsCapError)) await recordErrorRun(userId);
        throw error;
      });

      const relay = async function* (): AsyncGenerator<ChatEvent> {
        try {
          let step = first;
          while (!step.done) {
            const event = step.value;
            if (event.type === "delta") yield { event: "delta", data: { text: event.text } };
            else {
              const stored = await storeReply(userId, id, text, event);
              yield { event: "done", data: { messageId: stored.reply.id, proposals: stored.proposals } };
            }
            step = await stream.next();
          }
        } catch {
          await recordErrorRun(userId);
          yield { event: "error", data: { title: STREAM_FAILED_TITLE } };
        }
      };
      return relay();
    },
  };
};
