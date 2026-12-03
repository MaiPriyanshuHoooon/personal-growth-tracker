import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, lt } from "drizzle-orm";
import { z } from "zod";
import {
  AiUsageQuery,
  ApplicationProposalPayload,
  CardsProposalPayload,
  CoachAgent,
  CoachMessage,
  CoachThread,
  CoachTurnResponse,
  GuitarPlanPayload,
  InterviewCreate,
  InterviewDetail,
  MockMessage,
  MockSession,
  PROPOSAL_STATUSES,
  Proposal,
  ReschedulePayload,
  ScorecardProposalPayload,
  TrackProposalPayload,
  TurnRequest,
  TurnResponse,
} from "@pgt/contracts";
import { agentRuns, coachMessages, mockMessages, mockSessions, proposals } from "../../db/schema.js";
import { istToday, type Clock, type createTasksService } from "../tasks/index.js";
import { addDays, type createPlanningService } from "../planning/index.js";
import type { createTracksService } from "../tracks/index.js";
import type { Db } from "../tracks/repo.js";
import type { createRevisionService } from "../revision/index.js";
import type { createCareerService } from "../career/index.js";
import type { createInsightsService } from "../insights/index.js";
import { AgentsCapError, AgentsNotConfiguredError, type AgentsClient } from "./agents-client.js";
import { checkCaps, istDayBounds, type CapLimits } from "./domain/caps.js";
import { summariseUsage, usageWindowStart } from "./domain/usage.js";

export class InterviewConflictError extends Error {}

const AGENT_ID = "interviewer";
const GUITAR_TRACK_NAME = "Guitar";
const COACH_HISTORY_LIMIT = 30;
const INTERVIEW_HISTORY_LIMIT = 60;
const HINT_MESSAGE = "Hint please (next rung).";
const FINISH_MESSAGE = "Wrap up now with the scorecard and cards.";

const COACH_TOOLS = {
  guitar_coach: { tool: "propose_plan", kind: "plan", schema: GuitarPlanPayload },
  planner: { tool: "propose_reschedule", kind: "reschedule", schema: ReschedulePayload },
  skill_architect: { tool: "propose_track", kind: "track", schema: TrackProposalPayload },
  revision_coach: { tool: "propose_cards", kind: "cards", schema: CardsProposalPayload },
  career_coach: { tool: "propose_application", kind: "application", schema: ApplicationProposalPayload },
} as const;

const isUuid = (id: string) => z.uuid().safeParse(id).success;

const StatusFilter = z.enum(PROPOSAL_STATUSES).optional();

const RawProposal = z.object({ tool: z.string(), payload: z.unknown() });

const toSession = (row: typeof mockSessions.$inferSelect) => MockSession.parse(row);
const toMessage = (row: typeof mockMessages.$inferSelect) => MockMessage.parse(row);
const toCoachMessage = (row: typeof coachMessages.$inferSelect) => CoachMessage.parse(row);
const toProposal = (row: typeof proposals.$inferSelect) => Proposal.parse(row);

const sessionLabel = (session: { roundType: string; week: number }) => `${session.roundType} mock, week ${session.week}`;

type Deps = {
  agents: AgentsClient | undefined;
  limits: CapLimits;
  revision: Pick<ReturnType<typeof createRevisionService>, "createCards">;
  tasks: Pick<ReturnType<typeof createTasksService>, "createTask" | "moveTask" | "ownsAll">;
  tracks: Pick<ReturnType<typeof createTracksService>, "listTracks" | "createTrack">;
  career: Pick<ReturnType<typeof createCareerService>, "createApplication">;
  insights: Pick<ReturnType<typeof createInsightsService>, "getSummary">;
  planning: Pick<ReturnType<typeof createPlanningService>, "canApplyRoadmapOps" | "applyRoadmapOps">;
};

export const createInterviewRepo = (db: Db, clock: Clock, { agents, limits, revision, tasks, tracks, career, insights, planning }: Deps) => {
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

  const runAgent = async (
    userId: string,
    sessionId: string,
    history: { role: "user" | "model"; text: string }[],
    message: string,
    agentId: string = AGENT_ID,
  ) => {
    const client = requireAgents();
    await assertUnderCaps(userId);
    try {
      return await client.turn({ agentId, userId, sessionId, history, message });
    } catch (error) {
      if (!(error instanceof AgentsCapError)) {
        await db.insert(agentRuns).values({ userId, agent: agentId, tokensIn: 0, tokensOut: 0, status: "error", createdAt: clock.now() });
      }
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

  const validCoachProposals = (agent: CoachAgent, raw: unknown[]) => {
    const valid: { kind: Proposal["kind"]; payload: unknown }[] = [];
    const allowed = agent === "insights_analyst" ? undefined : COACH_TOOLS[agent];
    for (const item of raw) {
      const parsed = RawProposal.safeParse(item);
      const payload = parsed.success && allowed && parsed.data.tool === allowed.tool ? allowed.schema.safeParse(parsed.data.payload) : undefined;
      if (payload?.success) valid.push({ kind: allowed!.kind, payload: payload.data });
    }
    return { valid, dropped: raw.length - valid.length };
  };

  const pendingCoachProposals = async (userId: string, agent: CoachAgent) => {
    const rows = await db
      .select()
      .from(proposals)
      .where(and(eq(proposals.userId, userId), eq(proposals.agent, agent), eq(proposals.status, "pending")))
      .orderBy(asc(proposals.createdAt), asc(proposals.id));
    return rows.map(toProposal);
  };

  const coachMessagesOf = (userId: string, agent: CoachAgent) =>
    db
      .select()
      .from(coachMessages)
      .where(and(eq(coachMessages.userId, userId), eq(coachMessages.agent, agent)))
      .orderBy(asc(coachMessages.seq));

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
    const recent = await db
      .select()
      .from(mockMessages)
      .where(and(eq(mockMessages.sessionId, id), eq(mockMessages.userId, userId)))
      .orderBy(desc(mockMessages.seq))
      .limit(INTERVIEW_HISTORY_LIMIT);
    const history = recent.reverse().map(({ role, text }) => ({ role, text }));
    const result = await runAgent(userId, id, history, message);
    return recordTurn(userId, id, message, result);
  };

  const withInsights = async (userId: string, message: string) => {
    const { insights: autoInsights } = await insights.getSummary(userId, undefined);
    return `<insights>${JSON.stringify(autoInsights)}</insights>\n${message}`;
  };

  const takeCoachTurn = async (userId: string, agent: CoachAgent, message: string) => {
    requireAgents();
    const recent = await db
      .select()
      .from(coachMessages)
      .where(and(eq(coachMessages.userId, userId), eq(coachMessages.agent, agent)))
      .orderBy(desc(coachMessages.seq))
      .limit(COACH_HISTORY_LIMIT);
    const history = recent.reverse().map(({ role, text }) => ({ role, text }));
    const agentMessage = agent === "insights_analyst" ? await withInsights(userId, message) : message;
    const result = await runAgent(userId, randomUUID(), history, agentMessage, agent);
    const now = clock.now();
    const { valid, dropped } = validCoachProposals(agent, result.proposals);
    return db.transaction(async (tx) => {
      await tx.insert(coachMessages).values({ userId, agent, role: "user", text: message, createdAt: now });
      const [reply] = await tx.insert(coachMessages).values({ userId, agent, role: "model", text: result.text, createdAt: now }).returning();
      await tx.insert(agentRuns).values({
        userId,
        agent,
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
              .values(valid.map((item) => ({ ...item, userId, agent, createdAt: now })))
              .returning();
      return CoachTurnResponse.parse({ reply: toCoachMessage(reply!), proposals: stored.map(toProposal), dropped });
    });
  };

  const applyPlan = async (userId: string, plan: GuitarPlanPayload) => {
    const existing = (await tracks.listTracks(userId)).find((track) => track.name === GUITAR_TRACK_NAME);
    const track = existing ?? (await tracks.createTrack(userId, { name: GUITAR_TRACK_NAME, template: "skill", color: "ember" }));
    const firstDay = addDays(istToday(clock), 1);
    for (const { days } of plan.weeks) {
      for (const { offset, title, minutes } of days) {
        await tasks.createTask(userId, { trackId: track.id, plannedDate: addDays(firstDay, offset), title, minutes });
      }
    }
  };

  const canApply = (userId: string, proposal: Proposal) => {
    if (proposal.kind === "reschedule") return tasks.ownsAll(userId, proposal.payload.moves.map((move) => move.taskId));
    if (proposal.kind === "roadmap") return planning.canApplyRoadmapOps(userId, proposal.payload.ops);
    return true;
  };

  const decide = async (userId: string, id: string, status: "approved" | "rejected") => {
    if (!isUuid(id)) return null;
    const [existing] = await db
      .select()
      .from(proposals)
      .where(and(eq(proposals.id, id), eq(proposals.userId, userId)));
    if (!existing) return null;
    if (status === "approved" && !(await canApply(userId, toProposal(existing)))) return null;
    return db.transaction(async (tx) => {
      const [row] = await tx
        .update(proposals)
        .set({ status, decidedAt: clock.now() })
        .where(and(eq(proposals.id, id), eq(proposals.userId, userId), eq(proposals.status, "pending")))
        .returning();
      if (!row) throw new InterviewConflictError("proposal already decided");
      const proposal = toProposal(row);
      if (status === "approved" && proposal.kind === "reschedule") {
        for (const { taskId, date } of proposal.payload.moves) await tasks.moveTask(userId, taskId, { plannedDate: date }, tx);
      }
      return proposal;
    });
  };

  const applyApproved = async (userId: string, proposal: Proposal) => {
    const session = proposal.sourceSessionId ? await findSession(userId, proposal.sourceSessionId) : null;
    if (proposal.kind === "cards") {
      const fromMock = proposal.agent === "interviewer";
      const topic = session ? sessionLabel(session) : fromMock ? "mock" : "revision";
      await revision.createCards(userId, proposal.payload.cards.map(({ front, back }) => ({ topic, front, back })), fromMock ? "mock" : "agent");
    }
    if (proposal.kind === "plan") await applyPlan(userId, proposal.payload);
    if (proposal.kind === "track") {
      const { metrics, ...track } = proposal.payload;
      await tracks.createTrack(userId, { ...track, color: "azure" }, metrics);
    }
    if (proposal.kind === "application") await career.createApplication(userId, proposal.payload);
    if (proposal.kind === "roadmap") await planning.applyRoadmapOps(userId, proposal.payload.ops);
    if (proposal.kind === "scorecard" && session) {
      await db
        .update(mockSessions)
        .set({ status: "completed", scorecard: proposal.payload.scorecard, completedAt: clock.now() })
        .where(and(eq(mockSessions.id, session.id), eq(mockSessions.userId, userId)));
    }
  };

  return {
    assertUnderCaps,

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

    async getCoachThread(userId: string, agent: CoachAgent) {
      return CoachThread.parse({
        messages: (await coachMessagesOf(userId, agent)).map(toCoachMessage),
        proposals: await pendingCoachProposals(userId, agent),
      });
    },

    sendCoachTurn: (userId: string, agent: CoachAgent, input: unknown) => takeCoachTurn(userId, agent, TurnRequest.parse(input).message),

    async getUsage(userId: string, query: unknown) {
      const { days } = AiUsageQuery.parse(query);
      const now = clock.now();
      const runs = await db
        .select()
        .from(agentRuns)
        .where(and(eq(agentRuns.userId, userId), gte(agentRuns.createdAt, usageWindowStart(now, days))));
      return summariseUsage({ runs, now, days, limits });
    },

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
