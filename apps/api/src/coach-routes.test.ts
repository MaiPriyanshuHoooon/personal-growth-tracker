import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { Application, Card, CoachThread, CoachTurnResponse, InsightsSummary, InterviewDetail, MetricDefinition, Proposal, Task, TodayResponse, Track } from "@pgt/contracts";
import { agentRuns } from "./db/schema";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";
import { AgentsCapError, AgentsUnavailableError, type AgentsClient } from "./modules/interview/index.js";

const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const MODEL = "gemini-2.5-flash";
const COACH = "/coach/guitar_coach";
const TURN = "/coach/guitar_coach/turn";

type TurnCall = Parameters<AgentsClient["turn"]>[0];
type TurnReply = Awaited<ReturnType<AgentsClient["turn"]>>;

const reply = (text: string, proposals: unknown[] = [], tokensIn = 10, tokensOut = 5): TurnReply => ({
  text,
  proposals,
  usage: { tokensIn, tokensOut, model: MODEL },
});

const rawProposal = (tool: string, payload: unknown, userId = "agent-supplied-user") => ({ kind: "proposal", status: "pending", tool, user_id: userId, payload });

const day = (offset: number, title: string, minutes: number) => ({ offset, title, minutes });

const plan = {
  weeks: [
    { week: 1, days: [day(0, "Chromatic warm-up", 15), day(2, "G major scale", 20)] },
    { week: 2, days: [day(9, "Barre chords", 30)] },
  ],
};

const proposePlan = rawProposal("propose_plan", plan);
const proposeCards = rawProposal("propose_cards", { cards: [{ front: "Q", back: "A" }] });

const fakeAgents = () => {
  const calls: TurnCall[] = [];
  const script: (TurnReply | Error)[] = [];
  const agents: AgentsClient = {
    turn: async (input) => {
      calls.push(structuredClone(input));
      const next = script.shift() ?? reply(`Coach ${calls.length}`);
      if (next instanceof Error) throw next;
      return next;
    },
  };
  return { agents, calls, script };
};

let clock: Date;
let fake: ReturnType<typeof fakeAgents>;
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: TestClient;
let other: TestClient;

const setup = async (aiLimits?: { requests: number; tokens: number }) => {
  fake = fakeAgents();
  ctx = await createTestApp({ now: () => clock, agents: fake.agents, ...(aiLimits ? { aiLimits } : {}) });
  owner = await ctx.signedUp("owner@example.com");
  other = await ctx.signedUp("other@example.com");
};

beforeEach(async () => {
  clock = new Date("2026-11-30T04:00:00.000Z");
  await setup();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const userIdOf = async (user: TestClient) => ((await (await user.send("GET", "/auth/get-session")).json()) as { user: { id: string } }).user.id;

const threadOf = async (user: TestClient = owner) => {
  const res = await user.send("GET", COACH);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/json");
  return CoachThread.parse(await res.json());
};

const turn = async (message: string, user: TestClient = owner) => {
  const res = await user.send("POST", TURN, { message });
  expect(res.status).toBe(200);
  return CoachTurnResponse.parse(await res.json());
};

const lines = (thread: CoachThread) => thread.messages.map((m) => [m.role, m.text]);

const turnWithPlan = async (payload: unknown = plan) => {
  fake.script.push(reply("Here is your plan.", [rawProposal("propose_plan", payload)]));
  const res = await turn("Beginner, want to play songs");
  return res.proposals[0]!;
};

const decide = async (proposalId: string, decision: "approve" | "reject", user: TestClient = owner) => {
  const res = await user.send("POST", `/proposals/${proposalId}/${decision}`);
  expect(res.status).toBe(200);
  return Proposal.parse(await res.json());
};

const todayOf = async (date: string, user: TestClient = owner) => {
  const res = await user.send("GET", `/today?date=${date}`);
  expect(res.status).toBe(200);
  return TodayResponse.parse(await res.json());
};

const tracksOf = async (user: TestClient = owner) => {
  const res = await user.send("GET", "/tracks");
  expect(res.status).toBe(200);
  return Track.array().parse(await res.json());
};

const plannedTasks = async (dates: string[], user: TestClient = owner) =>
  (await Promise.all(dates.map((date) => todayOf(date, user)))).flatMap((today) =>
    today.tasks.map((t) => ({ plannedDate: t.plannedDate, title: t.title, minutes: t.minutes, trackId: t.trackId })),
  );

const NEW_AGENTS = ["planner", "skill_architect", "revision_coach", "insights_analyst", "career_coach"] as const;

const turnAs = async (agent: string, message: string, user: TestClient = owner) => {
  const res = await user.send("POST", `/coach/${agent}/turn`, { message });
  expect(res.status).toBe(200);
  return CoachTurnResponse.parse(await res.json());
};

const threadAs = async (agent: string, user: TestClient = owner) => {
  const res = await user.send("GET", `/coach/${agent}`);
  expect(res.status).toBe(200);
  return CoachThread.parse(await res.json());
};

const trackPayload = { name: "Rust", template: "skill", metrics: [{ label: "Minutes", type: "duration" }, { label: "Exercises", type: "count" }] };
const applicationPayload = { company: "Stripe", role: "Backend engineer", stage: "applied" };
const cardsPayload = { cards: [{ front: "What is a borrow?", back: "A reference" }, { front: "Lifetimes?", back: "Scopes of validity" }] };

const addTask = async (title: string, plannedDate = "2026-12-01", user: TestClient = owner) => {
  const created = await user.send("POST", "/tracks", { name: `${title} track`, template: "course", color: "azure" });
  const trackId = Track.parse(await created.json()).id;
  const res = await user.send("POST", "/tasks", { trackId, plannedDate, minutes: 30, title });
  expect(res.status).toBe(201);
  return Task.parse(await res.json());
};

const titlesOn = async (date: string, user: TestClient = owner) => (await todayOf(date, user)).tasks.map((t) => t.title);

const proposeAs = async (agent: string, tool: string, payload: unknown) => {
  fake.script.push(reply("Proposal", [rawProposal(tool, payload)]));
  const res = await turnAs(agent, "Propose something");
  expect(res.proposals).toHaveLength(1);
  return res.proposals[0]!;
};

const PLAN_DATES = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-10", "2026-12-11"];

describe("GET /coach/:agent", () => {
  it("returns an empty thread for a new user without calling the agent", async () => {
    expect(await threadOf()).toEqual({ messages: [], proposals: [] });
    expect(fake.calls).toEqual([]);
  });

  it.each([["interviewer"], ["unknown"], ["GUITAR_COACH"], ["guitar_coach%20"]])("GET /coach/%s returns 404", async (agent) => {
    await expectProblem(await owner.send("GET", `/coach/${agent}`), 404);
  });

  it("shows only this agent's pending proposals, not the interviewer's", async () => {
    fake.script.push(reply("Opening", [rawProposal("propose_cards", { cards: [{ front: "Q", back: "A" }] })]));
    const interview = await owner.send("POST", "/interviews", { roundType: "dsa", week: 3 });
    expect(InterviewDetail.parse(await interview.json()).proposals).toHaveLength(1);
    expect((await threadOf()).proposals).toEqual([]);
    const proposal = await turnWithPlan();
    expect((await threadOf()).proposals.map((p) => p.id)).toEqual([proposal.id]);
  });

  it("drops decided proposals from the thread", async () => {
    const proposal = await turnWithPlan();
    await decide(proposal.id, "reject");
    expect((await threadOf()).proposals).toEqual([]);
  });
});

describe("POST /coach/:agent/turn", () => {
  it("sends the message to guitar_coach with an empty history and stores both messages", async () => {
    const res = await turn("Hi coach");
    expect(res.reply).toMatchObject({ role: "model", text: "Coach 1", agent: "guitar_coach" });
    expect(res.proposals).toEqual([]);
    expect(res.dropped).toBe(0);
    expect(fake.calls).toEqual([
      { agentId: "guitar_coach", userId: await userIdOf(owner), sessionId: expect.any(String), message: "Hi coach", history: [] },
    ]);
    expect(lines(await threadOf())).toEqual([
      ["user", "Hi coach"],
      ["model", "Coach 1"],
    ]);
  });

  it("grows one rolling thread in order across turns", async () => {
    await turn("First");
    await turn("Second");
    expect(fake.calls[1]!.history).toEqual([
      { role: "user", text: "First" },
      { role: "model", text: "Coach 1" },
    ]);
    expect(lines(await threadOf())).toEqual([
      ["user", "First"],
      ["model", "Coach 1"],
      ["user", "Second"],
      ["model", "Coach 2"],
    ]);
  });

  it("sends only the last 30 messages as history, oldest first", async () => {
    await setup({ requests: 100, tokens: 1_000_000 });
    for (let i = 1; i <= 16; i += 1) await turn(`Message ${i}`);
    await turn("Message 17");
    const history = fake.calls[16]!.history;
    expect(history).toHaveLength(30);
    expect(history[0]).toEqual({ role: "user", text: "Message 2" });
    expect(history[29]).toEqual({ role: "model", text: "Coach 16" });
    expect((await threadOf()).messages).toHaveLength(34);
  });

  it("keeps threads separate per user", async () => {
    await turn("Mine");
    await turn("Theirs", other);
    expect(fake.calls[1]!.history).toEqual([]);
    expect(lines(await threadOf(other))).toEqual([
      ["user", "Theirs"],
      ["model", "Coach 2"],
    ]);
  });

  it("trims the message before sending and storing it", async () => {
    await turn("  Beginner \n");
    expect(fake.calls[0]!.message).toBe("Beginner");
    expect(lines(await threadOf())[0]).toEqual(["user", "Beginner"]);
  });

  it("writes one ok agent_runs row tagged guitar_coach", async () => {
    fake.script.push(reply("Hi", [], 120, 45));
    await turn("Hello");
    const runs = await ctx.db.select().from(agentRuns);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ userId: await userIdOf(owner), agent: "guitar_coach", tokensIn: 120, tokensOut: 45, model: MODEL, status: "ok" });
  });

  it.each([["interviewer"], ["unknown"], ["GUITAR_COACH"]])("POST /coach/%s/turn returns 404 and calls no agent", async (agent) => {
    await expectProblem(await owner.send("POST", `/coach/${agent}/turn`, { message: "Hi" }), 404);
    expect(fake.calls).toEqual([]);
  });

  it.each([
    ["an empty message", { message: "" }],
    ["a whitespace-only message", { message: "   " }],
    ["a message over 4000 chars", { message: "a".repeat(4001) }],
    ["a numeric message", { message: 42 }],
    ["no message", {}],
    ["a non-object body", ["hi"]],
    ["malformed JSON", "{not json"],
    ["no body", undefined],
  ])("with %s returns 400 problem+json and leaves the thread alone", async (_label, body) => {
    await expectProblem(await owner.send("POST", TURN, body), 400);
    expect(fake.calls).toEqual([]);
    expect(await threadOf()).toEqual({ messages: [], proposals: [] });
  });
});

describe("plan proposals from the coach", () => {
  it("stores propose_plan as a pending plan proposal from guitar_coach", async () => {
    fake.script.push(reply("Here is your plan.", [proposePlan]));
    const res = await turn("Beginner, 20 minutes a day");
    expect(res.dropped).toBe(0);
    expect(res.proposals).toHaveLength(1);
    expect(res.proposals[0]).toMatchObject({ kind: "plan", agent: "guitar_coach", status: "pending", payload: plan, sourceSessionId: null, decidedAt: null });
    expect((await threadOf()).proposals).toEqual(res.proposals);
    const pending = await owner.send("GET", "/proposals?status=pending");
    expect(Proposal.array().parse(await pending.json())).toEqual(res.proposals);
  });

  it.each([
    ["no weeks", [rawProposal("propose_plan", { weeks: [] })], [], 1],
    ["five weeks", [rawProposal("propose_plan", { weeks: [1, 2, 3, 4, 4].map((week) => ({ week, days: [day(0, "Scales", 15)] })) })], [], 1],
    ["week 5", [rawProposal("propose_plan", { weeks: [{ week: 5, days: [day(0, "Scales", 15)] }] })], [], 1],
    ["offset 28", [rawProposal("propose_plan", { weeks: [{ week: 4, days: [day(28, "Scales", 15)] }] })], [], 1],
    ["4 minutes", [rawProposal("propose_plan", { weeks: [{ week: 1, days: [day(0, "Scales", 4)] }] })], [], 1],
    ["121 minutes", [rawProposal("propose_plan", { weeks: [{ week: 1, days: [day(0, "Scales", 121)] }] })], [], 1],
    ["a missing title", [rawProposal("propose_plan", { weeks: [{ week: 1, days: [{ offset: 0, minutes: 15 }] }] })], [], 1],
    ["a cards proposal the coach may not make", [proposeCards], [], 1],
    ["an unknown tool", [rawProposal("delete_everything", { all: true })], [], 1],
    ["one valid and one invalid", [proposePlan, rawProposal("propose_plan", { weeks: [] })], ["plan"], 1],
  ] as [string, unknown[], string[], number][])("drops %s and counts it", async (_label, raw, kept, dropped) => {
    fake.script.push(reply("Reply", raw));
    const res = await turn("Plan please");
    expect(res.proposals.map((p) => p.kind)).toEqual(kept);
    expect(res.dropped).toBe(dropped);
    expect((await threadOf()).proposals.map((p) => p.kind)).toEqual(kept);
  });

  it("ignores the agent-supplied user_id and stores the proposal for the caller", async () => {
    fake.script.push(reply("Plan", [rawProposal("propose_plan", plan, await userIdOf(other))]));
    const res = await turn("Plan please");
    expect((await threadOf()).proposals.map((p) => p.id)).toEqual([res.proposals[0]!.id]);
    expect((await threadOf(other)).proposals).toEqual([]);
  });

  it("writes no tasks and no track before approval", async () => {
    await turnWithPlan();
    expect(await plannedTasks(PLAN_DATES)).toEqual([]);
    expect(await tracksOf()).toEqual([]);
  });
});

describe("approving a plan", () => {
  it.each([
    ["UTC morning", "2026-11-30T04:00:00.000Z", ["2026-12-01", "2026-12-03", "2026-12-10"]],
    ["IST midnight", "2026-11-30T18:30:00.000Z", ["2026-12-02", "2026-12-04", "2026-12-11"]],
  ])("at %s creates a Guitar track and tasks from tomorrow IST plus offset", async (_label, now, [d0, d2, d9]) => {
    const proposal = await turnWithPlan();
    clock = new Date(now);
    const decided = await decide(proposal.id, "approve");
    expect(decided).toMatchObject({ id: proposal.id, kind: "plan", agent: "guitar_coach", status: "approved" });
    expect(decided.decidedAt).toBeInstanceOf(Date);
    const tracks = await tracksOf();
    expect(tracks.map((t) => t.name)).toEqual(["Guitar"]);
    const trackId = tracks[0]!.id;
    expect(await plannedTasks(PLAN_DATES)).toEqual([
      { plannedDate: d0, title: "Chromatic warm-up", minutes: 15, trackId },
      { plannedDate: d2, title: "G major scale", minutes: 20, trackId },
      { plannedDate: d9, title: "Barre chords", minutes: 30, trackId },
    ]);
  });

  it("reuses an existing Guitar track", async () => {
    const created = await owner.send("POST", "/tracks", { name: "Guitar", template: "skill", color: "ember" });
    const guitar = Track.parse(await created.json());
    await owner.send("POST", "/tracks", { name: "DSA", template: "course", color: "azure" });
    const proposal = await turnWithPlan();
    await decide(proposal.id, "approve");
    expect((await tracksOf()).filter((t) => t.name === "Guitar").map((t) => t.id)).toEqual([guitar.id]);
    expect(new Set((await plannedTasks(PLAN_DATES)).map((t) => t.trackId))).toEqual(new Set([guitar.id]));
  });

  it("ignores another user's Guitar track", async () => {
    const created = await other.send("POST", "/tracks", { name: "Guitar", template: "skill", color: "ember" });
    const theirs = Track.parse(await created.json());
    const proposal = await turnWithPlan();
    await decide(proposal.id, "approve");
    const mine = await tracksOf();
    expect(mine.map((t) => t.name)).toEqual(["Guitar"]);
    expect(mine[0]!.id).not.toBe(theirs.id);
    expect(await plannedTasks(PLAN_DATES, other)).toEqual([]);
  });

  it("rejecting writes no tasks and no track", async () => {
    const proposal = await turnWithPlan();
    expect(await decide(proposal.id, "reject")).toMatchObject({ status: "rejected", agent: "guitar_coach" });
    expect(await plannedTasks(PLAN_DATES)).toEqual([]);
    expect(await tracksOf()).toEqual([]);
  });

  it.each([
    ["approve", "approve"],
    ["approve", "reject"],
    ["reject", "approve"],
  ] as const)("%s then %s returns 409 and writes no more tasks", async (first, second) => {
    const proposal = await turnWithPlan();
    await decide(proposal.id, first);
    const before = await plannedTasks(PLAN_DATES);
    await expectProblem(await owner.send("POST", `/proposals/${proposal.id}/${second}`), 409);
    expect(await plannedTasks(PLAN_DATES)).toEqual(before);
  });

  it("another user cannot approve it", async () => {
    const proposal = await turnWithPlan();
    await expectProblem(await other.send("POST", `/proposals/${proposal.id}/approve`), 404);
    expect(await plannedTasks(PLAN_DATES)).toEqual([]);
    expect(await tracksOf(other)).toEqual([]);
  });
});

describe("coach caps, failures and configuration", () => {
  const capped = { status: 429, title: "Daily AI limit reached" };

  it("after the request cap, a turn returns 429 and the agent is not called", async () => {
    await setup({ requests: 1, tokens: 1_000_000 });
    await turn("First");
    const before = await threadOf();
    expect(await expectProblem(await owner.send("POST", TURN, { message: "Again" }), 429)).toMatchObject(capped);
    expect(fake.calls).toHaveLength(1);
    expect(await threadOf()).toEqual(before);
  });

  it("shares the daily cap with the interviewer", async () => {
    await setup({ requests: 1, tokens: 1_000_000 });
    expect((await owner.send("POST", "/interviews", { roundType: "dsa", week: 3 })).status).toBe(201);
    await expectProblem(await owner.send("POST", TURN, { message: "Hi" }), 429);
    expect(fake.calls).toHaveLength(1);
  });

  it("an AgentsCapError returns 429 and records no run", async () => {
    fake.script.push(new AgentsCapError("daily AI cap reached"));
    expect(await expectProblem(await owner.send("POST", TURN, { message: "Hi" }), 429)).toMatchObject(capped);
    expect(await ctx.db.select().from(agentRuns)).toEqual([]);
  });

  it("AgentsUnavailableError returns 502, stores no messages and records an error run", async () => {
    fake.script.push(new AgentsUnavailableError("down"));
    const body = await expectProblem(await owner.send("POST", TURN, { message: "Hi" }), 502);
    expect(JSON.stringify(body)).not.toContain("down");
    expect(await threadOf()).toEqual({ messages: [], proposals: [] });
    const runs = await ctx.db.select().from(agentRuns).where(eq(agentRuns.status, "error"));
    expect(runs.map((r) => r.agent)).toEqual(["guitar_coach"]);
  });

  describe("with no agents client and no AGENTS_URL or INTERNAL_TOKEN", () => {
    beforeEach(async () => {
      vi.stubEnv("AGENTS_URL", undefined);
      vi.stubEnv("INTERNAL_TOKEN", undefined);
      ctx = await createTestApp({ now: () => clock });
      owner = await ctx.signedUp("owner@example.com");
    });

    it("POST turn returns 503 and GET still works", async () => {
      expect(await expectProblem(await owner.send("POST", TURN, { message: "Hi" }), 503)).toMatchObject({ title: "AI is not configured" });
      expect(await threadOf()).toEqual({ messages: [], proposals: [] });
    });
  });
});

describe("coach routes: missing proposal ids", () => {
  it.each([["approve"], ["reject"]])("POST /proposals/:id/%s returns 404 for a missing id", async (decision) => {
    await expectProblem(await owner.send("POST", `/proposals/${MISSING_ID}/${decision}`), 404);
  });
});

type Actor = "anonymous" | "forged" | "other" | "owner";
type Ids = { proposalId: string };

const routes = [
  { route: "GET /coach/guitar_coach", method: "GET", path: () => COACH, body: undefined, other: 200, owner: 200 },
  { route: "POST /coach/guitar_coach/turn", method: "POST", path: () => TURN, body: { message: "Hijack" }, other: 200, owner: 200 },
  { route: "GET /coach/unknown", method: "GET", path: () => "/coach/unknown", body: undefined, other: 404, owner: 404 },
  { route: "POST /proposals/:id/approve (plan)", method: "POST", path: ({ proposalId }: Ids) => `/proposals/${proposalId}/approve`, body: undefined, other: 404, owner: 200 },
  { route: "POST /proposals/:id/reject (plan)", method: "POST", path: ({ proposalId }: Ids) => `/proposals/${proposalId}/reject`, body: undefined, other: 404, owner: 200 },
] as const;

const actors: Actor[] = ["anonymous", "forged", "other", "owner"];

describe("coach authz matrix", () => {
  it.each(
    routes.flatMap((row) =>
      actors.map((actor) => ({ ...row, actor, expected: actor === "anonymous" || actor === "forged" ? 401 : row[actor] })),
    ),
  )("$route as $actor returns $expected", async ({ method, path, body, actor, expected }) => {
    const proposal = await turnWithPlan();
    const before = await threadOf();
    const callsBefore = fake.calls.length;
    const caller = actor === "owner" ? owner : actor === "other" ? other : ctx.client();
    const forged = actor === "forged" ? { cookie: "better-auth.session_token=forged.value" } : {};
    const res = await caller.send(method, path({ proposalId: proposal.id }), body, forged);
    if (expected >= 400) {
      await expectProblem(res, expected);
      expect(fake.calls).toHaveLength(callsBefore);
    } else expect(res.status).toBe(expected);
    if (actor !== "owner") {
      expect(await threadOf()).toEqual(before);
      expect(await plannedTasks(PLAN_DATES)).toEqual([]);
      expect(await tracksOf()).toEqual([]);
    }
    if (actor === "other" && expected === 200 && method === "GET") {
      expect(CoachThread.parse(await res.json())).toEqual({ messages: [], proposals: [] });
    }
    if (actor === "other" && expected === 200 && method === "POST") {
      expect(fake.calls.at(-1)!.history).toEqual([]);
    }
  });
});

describe("new coach agents", () => {
  it.each(NEW_AGENTS)("GET /coach/%s returns an empty thread", async (agent) => {
    expect(await threadAs(agent)).toEqual({ messages: [], proposals: [] });
  });

  it.each(NEW_AGENTS)("POST /coach/%s/turn calls that agent, stores the thread and tags the run", async (agent) => {
    const res = await turnAs(agent, "Hi");
    expect(res.reply).toMatchObject({ role: "model", text: "Coach 1", agent });
    expect(fake.calls[0]).toMatchObject({ agentId: agent, userId: await userIdOf(owner), history: [] });
    expect(lines(await threadAs(agent))).toEqual([
      ["user", "Hi"],
      ["model", "Coach 1"],
    ]);
    expect(await threadOf()).toEqual({ messages: [], proposals: [] });
    const runs = await ctx.db.select().from(agentRuns);
    expect(runs.map((r) => r.agent)).toEqual([agent]);
  });

  it("keeps each agent's thread and history separate", async () => {
    await turnAs("planner", "Plan my week");
    await turnAs("career_coach", "Help me apply");
    expect(fake.calls[1]!.history).toEqual([]);
    expect(lines(await threadAs("planner"))).toEqual([
      ["user", "Plan my week"],
      ["model", "Coach 1"],
    ]);
  });

  it.each([
    ["planner", "propose_reschedule", { moves: [{ taskId: MISSING_ID, date: "2026-12-05" }] }, "reschedule"],
    ["skill_architect", "propose_track", trackPayload, "track"],
    ["revision_coach", "propose_cards", cardsPayload, "cards"],
    ["career_coach", "propose_application", applicationPayload, "application"],
  ])("%s maps %s to a pending %s proposal", async (agent, tool, payload, kind) => {
    const proposal = await proposeAs(agent, tool, payload);
    expect(proposal).toMatchObject({ kind, agent, status: "pending", payload, sourceSessionId: null, decidedAt: null });
    expect((await threadAs(agent)).proposals.map((p) => p.id)).toEqual([proposal.id]);
  });

  it.each([
    ["planner", "propose_plan", plan],
    ["planner", "propose_track", trackPayload],
    ["planner", "propose_reschedule", { moves: [] }],
    ["planner", "propose_reschedule", { moves: Array(51).fill({ taskId: MISSING_ID, date: "2026-12-05" }) }],
    ["planner", "propose_reschedule", { moves: [{ taskId: "nope", date: "2026-12-05" }] }],
    ["skill_architect", "propose_cards", cardsPayload],
    ["skill_architect", "propose_track", { ...trackPayload, metrics: Array(9).fill({ label: "Minutes", type: "duration" }) }],
    ["skill_architect", "propose_track", { ...trackPayload, template: "hobby" }],
    ["revision_coach", "propose_track", trackPayload],
    ["revision_coach", "propose_cards", { cards: [] }],
    ["career_coach", "propose_reschedule", { moves: [{ taskId: MISSING_ID, date: "2026-12-05" }] }],
    ["career_coach", "propose_application", { ...applicationPayload, stage: "ghosted" }],
    ["career_coach", "propose_application", { ...applicationPayload, company: "" }],
    ["insights_analyst", "propose_cards", cardsPayload],
    ["insights_analyst", "propose_application", applicationPayload],
    ["guitar_coach", "propose_reschedule", { moves: [{ taskId: MISSING_ID, date: "2026-12-05" }] }],
    ["guitar_coach", "propose_application", applicationPayload],
  ])("%s drops %s with this payload and counts it", async (agent, tool, payload) => {
    fake.script.push(reply("Reply", [rawProposal(tool, payload)]));
    const res = await turnAs(agent, "Go");
    expect(res.proposals).toEqual([]);
    expect(res.dropped).toBe(1);
    expect((await threadAs(agent)).proposals).toEqual([]);
  });
});

describe("approving new proposal kinds", () => {
  it("reschedule moves the caller's tasks to the proposed dates", async () => {
    const first = await addTask("Graphs");
    const second = await addTask("Heaps");
    const kept = await addTask("Tries");
    const proposal = await proposeAs("planner", "propose_reschedule", {
      moves: [
        { taskId: first.id, date: "2026-12-05" },
        { taskId: second.id, date: "2026-12-06" },
      ],
    });
    expect(await titlesOn("2026-12-01")).toEqual(["Graphs", "Heaps", "Tries"]);
    expect(await decide(proposal.id, "approve")).toMatchObject({ kind: "reschedule", agent: "planner", status: "approved" });
    expect(await titlesOn("2026-12-01")).toEqual([kept.title]);
    expect(await titlesOn("2026-12-05")).toEqual(["Graphs"]);
    expect(await titlesOn("2026-12-06")).toEqual(["Heaps"]);
  });

  it.each([
    ["another user's task", true],
    ["a missing task", false],
  ])("reschedule including %s returns 404 and moves nothing", async (_label, foreign) => {
    const mine = await addTask("Graphs");
    const theirs = await addTask("Theirs", "2026-12-01", other);
    const proposal = await proposeAs("planner", "propose_reschedule", {
      moves: [
        { taskId: mine.id, date: "2026-12-05" },
        { taskId: foreign ? theirs.id : MISSING_ID, date: "2026-12-05" },
      ],
    });
    await expectProblem(await owner.send("POST", `/proposals/${proposal.id}/approve`), 404);
    expect(await titlesOn("2026-12-01")).toEqual(["Graphs"]);
    expect(await titlesOn("2026-12-05")).toEqual([]);
    expect(await titlesOn("2026-12-01", other)).toEqual(["Theirs"]);
  });

  it("reschedule whose third move hits a full day returns 409, moves nothing and stays pending for a retry", async () => {
    const first = await addTask("Graphs");
    const second = await addTask("Heaps");
    const third = await addTask("Tries");
    const blocker = await addTask("Blocker", "2026-12-07");
    const filler = await owner.send("POST", "/tasks", { trackId: blocker.trackId, plannedDate: "2026-12-07", minutes: 90, title: "Filler" });
    expect(filler.status).toBe(201);
    const proposal = await proposeAs("planner", "propose_reschedule", {
      moves: [
        { taskId: first.id, date: "2026-12-05" },
        { taskId: second.id, date: "2026-12-06" },
        { taskId: third.id, date: "2026-12-07" },
      ],
    });
    expect(await expectProblem(await owner.send("POST", `/proposals/${proposal.id}/approve`), 409)).toMatchObject({ title: "Day is full" });
    expect(await titlesOn("2026-12-01")).toEqual(["Graphs", "Heaps", "Tries"]);
    expect(await titlesOn("2026-12-05")).toEqual([]);
    expect(await titlesOn("2026-12-06")).toEqual([]);
    expect(await titlesOn("2026-12-07")).toEqual(["Blocker", "Filler"]);
    const pending = Proposal.array().parse(await (await owner.send("GET", "/proposals?status=pending")).json());
    expect(pending.map((p) => p.id)).toEqual([proposal.id]);
    expect((await owner.send("DELETE", `/tasks/${blocker.id}`)).status).toBe(204);
    expect(await decide(proposal.id, "approve")).toMatchObject({ kind: "reschedule", status: "approved" });
    expect(await titlesOn("2026-12-01")).toEqual([]);
    expect(await titlesOn("2026-12-07")).toEqual(["Filler", "Tries"]);
  });

  it("another user cannot approve a reschedule", async () => {
    const task = await addTask("Graphs");
    const proposal = await proposeAs("planner", "propose_reschedule", { moves: [{ taskId: task.id, date: "2026-12-05" }] });
    await expectProblem(await other.send("POST", `/proposals/${proposal.id}/approve`), 404);
    expect(await titlesOn("2026-12-01")).toEqual(["Graphs"]);
  });

  it("track creates the track with its metric definitions", async () => {
    const proposal = await proposeAs("skill_architect", "propose_track", trackPayload);
    expect(await tracksOf()).toEqual([]);
    expect(await decide(proposal.id, "approve")).toMatchObject({ kind: "track", status: "approved" });
    const tracks = await tracksOf();
    expect(tracks).toMatchObject([{ name: "Rust", template: "skill", parentId: null }]);
    const metrics = await owner.send("GET", `/tracks/${tracks[0]!.id}/metrics`);
    expect(MetricDefinition.array().parse(await metrics.json()).map((m) => [m.label, m.type])).toEqual([
      ["Minutes", "duration"],
      ["Exercises", "count"],
    ]);
    expect(await tracksOf(other)).toEqual([]);
  });

  it("cards create new active cards with source agent", async () => {
    const proposal = await proposeAs("revision_coach", "propose_cards", cardsPayload);
    await decide(proposal.id, "approve");
    const res = await owner.send("GET", "/cards");
    const cards = Card.array().parse(await res.json());
    expect(cards.map((c) => [c.front, c.back])).toEqual(cardsPayload.cards.map((c) => [c.front, c.back]));
    cards.forEach((card) => expect(card).toMatchObject({ source: "agent", step: 0, pool: "active" }));
    expect(Card.array().parse(await (await other.send("GET", "/cards")).json())).toEqual([]);
  });

  it("application creates a career application", async () => {
    const proposal = await proposeAs("career_coach", "propose_application", applicationPayload);
    await decide(proposal.id, "approve");
    const res = await owner.send("GET", "/career/applications");
    expect(Application.array().parse(await res.json())).toMatchObject([{ ...applicationPayload, position: 0 }]);
    expect(Application.array().parse(await (await other.send("GET", "/career/applications")).json())).toEqual([]);
  });

  it.each([
    ["planner", "propose_reschedule", { moves: [{ taskId: MISSING_ID, date: "2026-12-05" }] }],
    ["skill_architect", "propose_track", trackPayload],
    ["career_coach", "propose_application", applicationPayload],
  ])("rejecting a %s proposal writes nothing", async (agent, tool, payload) => {
    const proposal = await proposeAs(agent, tool, payload);
    expect(await decide(proposal.id, "reject")).toMatchObject({ status: "rejected", agent });
    expect(await tracksOf()).toEqual([]);
    expect(Application.array().parse(await (await owner.send("GET", "/career/applications")).json())).toEqual([]);
  });
});

describe("insights_analyst context", () => {
  it("prefixes the message with the caller's auto-insights but stores only the user text", async () => {
    clock = new Date("2026-11-29T04:00:00.000Z");
    const task = await addTask("Graphs", "2026-11-29");
    expect((await owner.send("POST", `/tasks/${task.id}/complete`)).status).toBe(200);
    clock = new Date("2026-11-30T04:00:00.000Z");
    const summary = InsightsSummary.parse(await (await owner.send("GET", "/insights/summary")).json());
    expect(summary.insights.length).toBeGreaterThan(0);
    await turnAs("insights_analyst", "  How am I doing? ");
    expect(fake.calls[0]!.message).toBe(`<insights>${JSON.stringify(summary.insights)}</insights>\nHow am I doing?`);
    expect(lines(await threadAs("insights_analyst"))[0]).toEqual(["user", "How am I doing?"]);
    await turnAs("insights_analyst", "And now?");
    expect(fake.calls[1]!.history[0]).toEqual({ role: "user", text: "How am I doing?" });
  });

  it("never includes another user's insights", async () => {
    clock = new Date("2026-11-29T04:00:00.000Z");
    const task = await addTask("Theirs", "2026-11-29", other);
    expect((await other.send("POST", `/tasks/${task.id}/complete`)).status).toBe(200);
    clock = new Date("2026-11-30T04:00:00.000Z");
    const mine = InsightsSummary.parse(await (await owner.send("GET", "/insights/summary")).json());
    await turnAs("insights_analyst", "Hi");
    expect(fake.calls[0]!.message).toBe(`<insights>${JSON.stringify(mine.insights)}</insights>\nHi`);
  });

  it.each([["guitar_coach"], ["planner"]])("%s gets the plain message", async (agent) => {
    await turnAs(agent, "Hi");
    expect(fake.calls[0]!.message).toBe("Hi");
  });
});
