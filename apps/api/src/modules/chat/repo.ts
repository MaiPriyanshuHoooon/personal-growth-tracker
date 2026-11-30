import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ChatSend, ChatThread, Conversation, ConversationCreate, ConversationUpdate } from "@pgt/contracts";
import { agentRuns, chatMessages, conversations } from "../../db/schema.js";
import { istToday, type Clock } from "../tasks/index.js";
import type { createTasksService } from "../tasks/index.js";
import type { createRevisionService } from "../revision/index.js";
import type { createInsightsService } from "../insights/index.js";
import type { createInterviewService, AgentsClient, StreamEvent } from "../interview/index.js";
import { AgentsCapError, AgentsNotConfiguredError } from "../interview/index.js";
import type { Db } from "../tracks/repo.js";

const AGENT_ID = "chat";
const DEFAULT_TITLE = "New chat";
const HISTORY_LIMIT = 30;
const STREAM_FAILED_TITLE = "The assistant is unavailable";

export type ChatEvent =
  | { event: "delta"; data: { text: string } }
  | { event: "done"; data: { messageId: string } }
  | { event: "error"; data: { title: string } };

type Deps = {
  agents: AgentsClient | undefined;
  interview: Pick<ReturnType<typeof createInterviewService>, "assertUnderCaps">;
  tasks: Pick<ReturnType<typeof createTasksService>, "getToday">;
  revision: Pick<ReturnType<typeof createRevisionService>, "getDue">;
  insights: Pick<ReturnType<typeof createInsightsService>, "getSummary">;
};

const isUuid = (id: string) => z.uuid().safeParse(id).success;

const toConversation = (row: typeof conversations.$inferSelect) => Conversation.parse(row);

export const createChatRepo = (db: Db, clock: Clock, { agents, interview, tasks, revision, insights }: Deps) => {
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
    const [todayView, due, summary] = await Promise.all([tasks.getToday(userId, today), revision.getDue(userId, today), insights.getSummary(userId, today)]);
    const context = {
      today,
      tasksToday: todayView.tasks.map(({ title, minutes, status }) => ({ title, minutes, status })),
      cardsDue: due.due.length,
      streak: summary.streak.current,
      forecast: summary.forecast,
    };
    return `<context>${JSON.stringify(context)}</context>\n${text}`;
  };

  const recordErrorRun = (userId: string) =>
    db.insert(agentRuns).values({ userId, agent: AGENT_ID, tokensIn: 0, tokensOut: 0, status: "error", createdAt: clock.now() });

  const storeReply = (userId: string, conversationId: string, done: Extract<StreamEvent, { type: "done" }>) => {
    const now = clock.now();
    return db.transaction(async (tx) => {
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
      return reply!;
    });
  };

  return {
    async createConversation(userId: string, input: unknown) {
      const { title } = ConversationCreate.parse(input);
      const now = clock.now();
      const [row] = await db
        .insert(conversations)
        .values({ userId, title: title ?? DEFAULT_TITLE, createdAt: now, updatedAt: now })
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
      return ChatThread.parse({ conversation, messages });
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
      await db.insert(chatMessages).values({ userId, conversationId: id, role: "user", text, createdAt: clock.now() });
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
              const reply = await storeReply(userId, id, event);
              yield { event: "done", data: { messageId: reply.id } };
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
