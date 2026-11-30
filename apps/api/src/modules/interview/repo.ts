import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, lt } from "drizzle-orm";
import { z } from "zod";
import {
  CardsProposalPayload,
  InterviewCreate,
  InterviewDetail,
  MockMessage,
  MockSession,
  PROPOSAL_STATUSES,
  Proposal,
  ScorecardProposalPayload,
  TurnRequest,
  TurnResponse,
} from "@pgt/contracts";
import { agentRuns, mockMessages, mockSessions, proposals } from "../../db/schema.js";
import type { Clock } from "../tasks/index.js";
import type { Db } from "../tracks/repo.js";
import type { createRevisionService } from "../revision/index.js";
import { AgentsCapError, AgentsNotConfiguredError, type AgentsClient } from "./agents-client.js";
import { checkCaps, istDayBounds, type CapLimits } from "./domain/caps.js";

export class InterviewConflictError extends Error {}

const AGENT_ID = "interviewer";
const HINT_MESSAGE = "Hint please (next rung).";
const FINISH_MESSAGE = "Wrap up now with the scorecard and cards.";

const isUuid = (id: string) => z.uuid().safeParse(id).success;

const StatusFilter = z.enum(PROPOSAL_STATUSES).optional();

const RawProposal = z.object({ tool: z.string(), payload: z.unknown() });

const toSession = (row: typeof mockSessions.$inferSelect) => MockSession.parse(row);
const toMessage = (row: typeof mockMessages.$inferSelect) => MockMessage.parse(row);
const toProposal = (row: typeof proposals.$inferSelect) => Proposal.parse(row);

const sessionLabel = (session: { roundType: string; week: number }) => `${session.roundType} mock, week ${session.week}`;

type Deps = {
  agents: AgentsClient | undefined;
  limits: CapLimits;
  revision: Pick<ReturnType<typeof createRevisionService>, "createCards">;
};

export const createInterviewRepo = (db: Db, clock: Clock, { agents, limits, revision }: Deps) => {
  const findSession = async (userId: string, id: string) => {
    if (!isUuid(id)) return null;
    const [row] = await db
      .select()
      .from(mockSessions)
      .where(and(eq(mockSessions.id, id), eq(mockSessions.userId, userId)));
    return row ?? null;
  };

  const messagesOf = (userId: string, sessionId: string) =>
    db
      .select()
      .from(mockMessages)
      .where(and(eq(mockMessages.sessionId, sessionId), eq(mockMessages.userId, userId)))
      .orderBy(asc(mockMessages.seq));

  const proposalsOf = (userId: string, sessionId: string) =>
    db
      .select()
      .from(proposals)
      .where(and(eq(proposals.sourceSessionId, sessionId), eq(proposals.userId, userId)))
      .orderBy(asc(proposals.createdAt), asc(proposals.id));

  const detailOf = async (userId: string, session: typeof mockSessions.$inferSelect) =>
    InterviewDetail.parse({
      session,
      messages: await messagesOf(userId, session.id),
      proposals: await proposalsOf(userId, session.id),
    });

  const requireAgents = () => {
    if (!agents) throw new AgentsNotConfiguredError("AI is not configured");
    return agents;
  };

  const assertUnderCaps = async (userId: string) => {
    const { start, end } = istDayBounds(clock.now());
    const runs = await db
      .select()
      .from(agentRuns)
      .where(and(eq(agentRuns.userId, userId), gte(agentRuns.createdAt, start), lt(agentRuns.createdAt, end)));
    if (!checkCaps({ runs, limits }).allowed) throw new AgentsCapError("daily AI limit reached");
  };

  const runAgent = async (userId: string, sessionId: string, history: { role: "user" | "model"; text: string }[], message: string) => {
    const client = requireAgents();
    await assertUnderCaps(userId);
    try {
      return await client.turn({ agentId: AGENT_ID, userId, sessionId, history, message });
    } catch (error) {
      await db.insert(agentRuns).values({ userId, agent: AGENT_ID, tokensIn: 0, tokensOut: 0, status: "error", createdAt: clock.now() });
      throw error;
    }
  };

  const validProposals = (raw: unknown[]) => {
    const valid: { kind: "cards" | "scorecard"; payload: unknown }[] = [];
    for (const item of raw) {
      const parsed = RawProposal.safeParse(item);
      const cards = parsed.success && parsed.data.tool === "propose_cards" ? CardsProposalPayload.safeParse(parsed.data.payload) : undefined;
      const scorecard = parsed.success && parsed.data.tool === "propose_scorecard" ? ScorecardProposalPayload.safeParse(parsed.data.payload) : undefined;
      if (cards?.success) valid.push({ kind: "cards", payload: cards.data });
      else if (scorecard?.success) valid.push({ kind: "scorecard", payload: scorecard.data });
    }
    return { valid, dropped: raw.length - valid.length };
  };

  const recordTurn = async (
    userId: string,
    sessionId: string,
    userText: string | undefined,
    result: Awaited<ReturnType<AgentsClient["turn"]>>,
  ) => {
    const now = clock.now();
    const { valid, dropped } = validProposals(result.proposals);
    return db.transaction(async (tx) => {
      if (userText !== undefined) {
        await tx.insert(mockMessages).values({ userId, sessionId, role: "user", text: userText, createdAt: now });
      }
      const [reply] = await tx.insert(mockMessages).values({ userId, sessionId, role: "model", text: result.text, createdAt: now }).returning();
      await tx.insert(agentRuns).values({
        userId,
        agent: AGENT_ID,
        tokensIn: result.usage.tokensIn,
        tokensOut: result.usage.tokensOut,
        model: result.usage.model,
        status: "ok",
        createdAt: now,
      });
      const stored =
        valid.length === 0
          ? []
          : await tx
              .insert(proposals)
              .values(valid.map((item) => ({ ...item, userId, sourceSessionId: sessionId, createdAt: now })))
              .returning();
      return TurnResponse.parse({ reply: toMessage(reply!), proposals: stored.map(toProposal), dropped });
    });
  };

  const takeTurn = async (userId: string, id: string, message: string) => {
    const session = await findSession(userId, id);
    if (!session) return null;
    if (session.status === "completed") throw new InterviewConflictError("session is completed");
    requireAgents();
    const history = (await messagesOf(userId, id)).map(({ role, text }) => ({ role, text }));
    const result = await runAgent(userId, id, history, message);
    return recordTurn(userId, id, message, result);
  };

  const decide = async (userId: string, id: string, status: "approved" | "rejected") => {
    if (!isUuid(id)) return null;
    const [existing] = await db
      .select()
      .from(proposals)
      .where(and(eq(proposals.id, id), eq(proposals.userId, userId)));
    if (!existing) return null;
    const [claimed] = await db
      .update(proposals)
      .set({ status, decidedAt: clock.now() })
      .where(and(eq(proposals.id, id), eq(proposals.userId, userId), eq(proposals.status, "pending")))
      .returning();
    if (!claimed) throw new InterviewConflictError("proposal already decided");
    return toProposal(claimed);
  };

  const applyApproved = async (userId: string, proposal: Proposal) => {
    const session = proposal.sourceSessionId ? await findSession(userId, proposal.sourceSessionId) : null;
    if (proposal.kind === "cards") {
      const topic = session ? sessionLabel(session) : "mock";
      await revision.createCards(userId, proposal.payload.cards.map(({ front, back }) => ({ topic, front, back })), "mock");
    }
    if (proposal.kind === "scorecard" && session) {
      await db
        .update(mockSessions)
        .set({ status: "completed", scorecard: proposal.payload.scorecard, completedAt: clock.now() })
        .where(and(eq(mockSessions.id, session.id), eq(mockSessions.userId, userId)));
    }
  };

  return {
    async startInterview(userId: string, input: unknown) {
      const { roundType, week } = InterviewCreate.parse(input);
      const sessionId = randomUUID();
      const result = await runAgent(userId, sessionId, [], `Start a ${roundType} mock for week ${week}.`);
      const [session] = await db
        .insert(mockSessions)
        .values({ id: sessionId, userId, roundType, week, createdAt: clock.now() })
        .returning();
      await recordTurn(userId, sessionId, undefined, result);
      return detailOf(userId, session!);
    },

    async listInterviews(userId: string) {
      const rows = await db.select().from(mockSessions).where(eq(mockSessions.userId, userId)).orderBy(desc(mockSessions.createdAt));
      return rows.map(toSession);
    },

    async getInterview(userId: string, id: string) {
      const session = await findSession(userId, id);
      return session ? detailOf(userId, session) : null;
    },

    sendTurn: (userId: string, id: string, input: unknown) => takeTurn(userId, id, TurnRequest.parse(input).message),

    askHint: (userId: string, id: string) => takeTurn(userId, id, HINT_MESSAGE),

    finishInterview: (userId: string, id: string) => takeTurn(userId, id, FINISH_MESSAGE),

    async listProposals(userId: string, status: string | undefined) {
      const filter = StatusFilter.parse(status);
      const rows = await db
        .select()
        .from(proposals)
        .where(filter ? and(eq(proposals.userId, userId), eq(proposals.status, filter)) : eq(proposals.userId, userId))
        .orderBy(asc(proposals.createdAt), asc(proposals.id));
      return rows.map(toProposal);
    },

    async approveProposal(userId: string, id: string) {
      const proposal = await decide(userId, id, "approved");
      if (proposal) await applyApproved(userId, proposal);
      return proposal;
    },

    rejectProposal: (userId: string, id: string) => decide(userId, id, "rejected"),
  };
};
