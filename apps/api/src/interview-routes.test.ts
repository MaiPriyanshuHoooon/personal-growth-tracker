import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { Card, InterviewDetail, MockSession, Proposal, TurnResponse } from "@pgt/contracts";
import { agentRuns, mockMessages, mockSessions } from "./db/schema";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";
import { AgentsCapError, AgentsUnavailableError, type AgentsClient } from "./modules/interview/index.js";

const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const MODEL = "gemini-2.5-flash";
const HINT_MESSAGE = "Hint please (next rung).";
const FINISH_MESSAGE = "Wrap up now with the scorecard and cards.";
const DSA_WEEK_3 = { roundType: "dsa", week: 3 };
const SESSION_TOPIC = "dsa mock, week 3";

type TurnCall = Parameters<AgentsClient["turn"]>[0];
type TurnReply = Awaited<ReturnType<AgentsClient["turn"]>>;

const reply = (text: string, proposals: unknown[] = [], tokensIn = 10, tokensOut = 5): TurnReply => ({
  text,
  proposals,
  usage: { tokensIn, tokensOut, model: MODEL },
});

const rawProposal = (tool: string, payload: unknown, userId = "agent-supplied-user") => ({ kind: "proposal", status: "pending", tool, user_id: userId, payload });

const flashcards = [
  { front: "When is BFS optimal?", back: "Unweighted shortest paths" },
  { front: "Dijkstra fails with?", back: "Negative edges" },
];

const criterion = { score: 3, evidence: "Explained BFS layering" };
const scorecard = {
  criteria: { correctness: criterion, problem_solving: criterion, communication: { score: 4, evidence: "Clear" }, depth: criterion, hint_handling: criterion },
  signal: "borderline",
  gaps: [
    { topic: "Union find", relearn: "Week 4 notes" },
    { topic: "Topological sort", relearn: "Week 5 notes" },
    { topic: "Heaps", relearn: "Week 2 notes" },
  ],
  model_answers: [{ question: "Shortest path?", outline: "BFS from source" }],
  flashcards: [flashcards[0]!, flashcards[1]!, { front: "Heapify cost?", back: "O(n)" }],
};

const proposeCards = rawProposal("propose_cards", { cards: flashcards });
const proposeScorecard = rawProposal("propose_scorecard", { scorecard });

const fakeAgents = () => {
  const calls: TurnCall[] = [];
  const script: (TurnReply | Error)[] = [];
  const agents: AgentsClient = {
    turn: async (input) => {
      calls.push(structuredClone(input));
      const next = script.shift() ?? reply(`Question ${calls.length}`);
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

const start = async (user: TestClient = owner, body: unknown = DSA_WEEK_3) => {
  const res = await user.send("POST", "/interviews", body);
  expect(res.status).toBe(201);
  expect(res.headers.get("content-type")).toContain("application/json");
  return InterviewDetail.parse(await res.json());
};

const turn = async (sessionId: string, message: string, user: TestClient = owner) => {
  const res = await user.send("POST", `/interviews/${sessionId}/turn`, { message });
  expect(res.status).toBe(200);
  return TurnResponse.parse(await res.json());
};

const detailOf = async (sessionId: string, user: TestClient = owner) => {
  const res = await user.send("GET", `/interviews/${sessionId}`);
  expect(res.status).toBe(200);
  return InterviewDetail.parse(await res.json());
};

const listSessions = async (user: TestClient = owner) => {
  const res = await user.send("GET", "/interviews");
  expect(res.status).toBe(200);
  return MockSession.array().parse(await res.json());
};

const listProposals = async (query = "", user: TestClient = owner) => {
  const res = await user.send("GET", `/proposals${query}`);
  expect(res.status).toBe(200);
  return Proposal.array().parse(await res.json());
};

const decide = async (proposalId: string, decision: "approve" | "reject", user: TestClient = owner) => {
  const res = await user.send("POST", `/proposals/${proposalId}/${decision}`);
  expect(res.status).toBe(200);
  return Proposal.parse(await res.json());
};

const listCards = async (user: TestClient = owner) => {
  const res = await user.send("GET", "/cards");
  expect(res.status).toBe(200);
  return Card.array().parse(await res.json());
};

const thread = (detail: InterviewDetail) => detail.messages.map((m) => [m.role, m.text]);

const startWithProposal = async (proposal: unknown) => {
  const { session } = await start();
  fake.script.push(reply("Here are some cards.", [proposal]));
  const res = await turn(session.id, "Done");
  return { session, proposal: res.proposals[0]! };
};

describe("POST /interviews", () => {
  it("returns 201 with an active session and the opening model message", async () => {
    const detail = await start();
    expect(detail.session).toMatchObject({ ...DSA_WEEK_3, status: "active", scorecard: null, completedAt: null });
    expect(thread(detail)).toEqual([["model", "Question 1"]]);
    expect(detail.messages[0]!.sessionId).toBe(detail.session.id);
    expect(detail.proposals).toEqual([]);
  });

  it("sends the setup message with an empty history to the interviewer agent", async () => {
    const detail = await start();
    expect(fake.calls).toEqual([
      { agentId: "interviewer", userId: await userIdOf(owner), sessionId: detail.session.id, message: "Start a dsa mock for week 3.", history: [] },
    ]);
  });

  it.each([
    ["concept", 1, "Start a concept mock for week 1."],
    ["system_design", 12, "Start a system_design mock for week 12."],
    ["behavioural", 34, "Start a behavioural mock for week 34."],
    ["full_loop", 20, "Start a full_loop mock for week 20."],
  ])("a %s mock for week %s sends %j", async (roundType, week, message) => {
    await start(owner, { roundType, week });
    expect(fake.calls[0]!.message).toBe(message);
  });

  it("GET /interviews/:id returns the same session and messages", async () => {
    const created = await start();
    expect(await detailOf(created.session.id)).toEqual(created);
  });

  it("writes one ok agent_runs row with the usage", async () => {
    fake.script.push(reply("Opening", [], 120, 45));
    await start();
    const runs = await ctx.db.select().from(agentRuns);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ userId: await userIdOf(owner), agent: "interviewer", tokensIn: 120, tokensOut: 45, model: MODEL, status: "ok" });
  });

  it.each([
    ["unknown round", { roundType: "trivia", week: 3 }],
    ["week 0", { roundType: "dsa", week: 0 }],
    ["week 35", { roundType: "dsa", week: 35 }],
    ["fractional week", { roundType: "dsa", week: 2.5 }],
    ["week as a string", { roundType: "dsa", week: "3" }],
    ["missing fields", {}],
    ["a non-object body", [DSA_WEEK_3]],
    ["malformed JSON", "{not json"],
    ["no body", undefined],
  ])("with %s returns 400 problem+json, calls no agent and creates nothing", async (_label, body) => {
    await expectProblem(await owner.send("POST", "/interviews", body), 400);
    expect(fake.calls).toEqual([]);
    expect(await listSessions()).toEqual([]);
  });
});

describe("GET /interviews", () => {
  it("lists the caller's sessions newest first", async () => {
    const first = await start(owner, { roundType: "concept", week: 1 });
    clock = new Date("2026-11-30T05:00:00.000Z");
    const second = await start(owner, { roundType: "ai", week: 2 });
    expect((await listSessions()).map((s) => s.id)).toEqual([second.session.id, first.session.id]);
    expect(await listSessions(other)).toEqual([]);
  });
});

describe("POST /interviews/:id/turn", () => {
  it("sends the prior history and stores the user message and the reply", async () => {
    const { session } = await start();
    const res = await turn(session.id, "Layer by layer");
    expect(res.reply).toMatchObject({ role: "model", text: "Question 2", sessionId: session.id });
    expect(res.proposals).toEqual([]);
    expect(res.dropped).toBe(0);
    expect(fake.calls[1]).toEqual({
      agentId: "interviewer",
      userId: await userIdOf(owner),
      sessionId: session.id,
      message: "Layer by layer",
      history: [{ role: "model", text: "Question 1" }],
    });
    expect(thread(await detailOf(session.id))).toEqual([
      ["model", "Question 1"],
      ["user", "Layer by layer"],
      ["model", "Question 2"],
    ]);
  });

  it("grows the history in order across turns", async () => {
    const { session } = await start();
    await turn(session.id, "First answer");
    await turn(session.id, "Second answer");
    expect(fake.calls[2]!.history).toEqual([
      { role: "model", text: "Question 1" },
      { role: "user", text: "First answer" },
      { role: "model", text: "Question 2" },
    ]);
    expect(thread(await detailOf(session.id))).toHaveLength(5);
  });

  it("trims the message before sending and storing it", async () => {
    const { session } = await start();
    await turn(session.id, "  Use BFS \n");
    expect(fake.calls[1]!.message).toBe("Use BFS");
    expect(thread(await detailOf(session.id))[1]).toEqual(["user", "Use BFS"]);
  });

  it.each([
    ["hint", HINT_MESSAGE],
    ["finish", FINISH_MESSAGE],
  ])("POST /interviews/:id/%s sends %j as a turn and stores both messages", async (action, message) => {
    const { session } = await start();
    const res = await owner.send("POST", `/interviews/${session.id}/${action}`);
    expect(res.status).toBe(200);
    expect(TurnResponse.parse(await res.json()).reply).toMatchObject({ role: "model", text: "Question 2" });
    expect(fake.calls[1]).toMatchObject({ message, history: [{ role: "model", text: "Question 1" }] });
    expect(thread(await detailOf(session.id))).toEqual([
      ["model", "Question 1"],
      ["user", message],
      ["model", "Question 2"],
    ]);
  });

  it("writes one agent_runs row per turn", async () => {
    const { session } = await start();
    fake.script.push(reply("Next", [], 200, 80));
    await turn(session.id, "Answer");
    const runs = await ctx.db.select().from(agentRuns);
    expect(runs.map((r) => [r.tokensIn, r.tokensOut, r.status]).sort()).toEqual([
      [10, 5, "ok"],
      [200, 80, "ok"],
    ]);
  });

  it.each([
    ["an empty message", { message: "" }],
    ["a whitespace-only message", { message: "   " }],
    ["a message over 4000 chars", { message: "a".repeat(4001) }],
    ["a numeric message", { message: 42 }],
    ["no message", {}],
    ["a non-object body", ["hi"]],
    ["malformed JSON", "{not json"],
  ])("with %s returns 400 problem+json and leaves the thread alone", async (_label, body) => {
    const before = await start();
    await expectProblem(await owner.send("POST", `/interviews/${before.session.id}/turn`, body), 400);
    expect(fake.calls).toHaveLength(1);
    expect(await detailOf(before.session.id)).toEqual(before);
  });
});

describe("proposals from the agent", () => {
  it("stores a propose_cards proposal as pending cards and returns it", async () => {
    const { session } = await start();
    fake.script.push(reply("Here are some cards.", [proposeCards]));
    const res = await turn(session.id, "Done");
    expect(res.dropped).toBe(0);
    expect(res.proposals).toHaveLength(1);
    expect(res.proposals[0]).toMatchObject({ kind: "cards", status: "pending", sourceSessionId: session.id, payload: { cards: flashcards }, decidedAt: null });
    expect((await detailOf(session.id)).proposals).toEqual(res.proposals);
    expect(await listProposals("?status=pending")).toEqual(res.proposals);
  });

  it("stores a propose_scorecard proposal as a pending scorecard", async () => {
    const { session } = await start();
    fake.script.push(reply("Scorecard ready.", [proposeScorecard]));
    const res = await owner.send("POST", `/interviews/${session.id}/finish`);
    expect(res.status).toBe(200);
    const body = TurnResponse.parse(await res.json());
    expect(body.proposals).toHaveLength(1);
    expect(body.proposals[0]).toMatchObject({ kind: "scorecard", status: "pending", payload: { scorecard } });
  });

  it("a proposal on the opening turn shows up in the created detail", async () => {
    fake.script.push(reply("Opening", [proposeCards]));
    const detail = await start();
    expect(detail.proposals.map((p) => [p.kind, p.status])).toEqual([["cards", "pending"]]);
  });

  it.each([
    ["no cards", [rawProposal("propose_cards", { cards: [] })], [], 1],
    ["a card without a back", [rawProposal("propose_cards", { cards: [{ front: "Q" }] })], [], 1],
    ["six cards", [rawProposal("propose_cards", { cards: Array(6).fill(flashcards[0]) })], [], 1],
    ["cards not an array", [rawProposal("propose_cards", { cards: "Q/A" })], [], 1],
    ["a scorecard with two gaps", [rawProposal("propose_scorecard", { scorecard: { ...scorecard, gaps: scorecard.gaps.slice(0, 2) } })], [], 1],
    ["a scorecard with an extra key", [rawProposal("propose_scorecard", { scorecard: { ...scorecard, notes: "x" } })], [], 1],
    ["an unknown tool", [rawProposal("delete_everything", { all: true })], [], 1],
    ["a non-object proposal", ["propose_cards"], [], 1],
    ["one valid and one invalid", [proposeCards, rawProposal("propose_cards", { cards: [] })], ["cards"], 1],
    ["two valid", [proposeCards, proposeScorecard], ["cards", "scorecard"], 0],
  ] as [string, unknown[], string[], number][])("drops %s and counts it", async (_label, raw, kept, dropped) => {
    const { session } = await start();
    fake.script.push(reply("Reply", raw));
    const res = await turn(session.id, "Answer");
    expect(res.proposals.map((p) => p.kind)).toEqual(kept);
    expect(res.dropped).toBe(dropped);
    expect((await listProposals()).map((p) => p.kind).sort()).toEqual([...kept].sort());
  });

  it("ignores the agent-supplied user_id and stores the proposal for the caller", async () => {
    const otherId = await userIdOf(other);
    const { proposal } = await startWithProposal(rawProposal("propose_cards", { cards: flashcards }, otherId));
    expect((await listProposals()).map((p) => p.id)).toEqual([proposal.id]);
    expect(await listProposals("", other)).toEqual([]);
  });

  it("writes nothing to cards before approval", async () => {
    await startWithProposal(proposeCards);
    expect(await listCards()).toEqual([]);
  });
});

describe("deciding proposals", () => {
  it.each([
    ["UTC morning", "2026-11-30T04:00:00.000Z", "2026-12-01"],
    ["IST midnight", "2026-11-30T18:30:00.000Z", "2026-12-02"],
  ])("approving cards at %s creates mock cards due %s with the session label as topic", async (_label, now, dueOn) => {
    const { proposal } = await startWithProposal(proposeCards);
    clock = new Date(now);
    const decided = await decide(proposal.id, "approve");
    expect(decided).toMatchObject({ id: proposal.id, status: "approved" });
    expect(decided.decidedAt).toBeInstanceOf(Date);
    const cards = await listCards();
    expect(cards.map((c) => c.front).sort()).toEqual(flashcards.map((c) => c.front).sort());
    cards.forEach((card) =>
      expect(card).toMatchObject({ topic: SESSION_TOPIC, source: "mock", step: 0, dueOn, pool: "active", resolveFromBlank: false }),
    );
    expect(await listCards(other)).toEqual([]);
  });

  it("approving a scorecard completes the session with it and creates no cards", async () => {
    const { session, proposal } = await startWithProposal(proposeScorecard);
    expect(await decide(proposal.id, "approve")).toMatchObject({ status: "approved", kind: "scorecard" });
    const detail = await detailOf(session.id);
    expect(detail.session).toMatchObject({ status: "completed", scorecard });
    expect(detail.session.completedAt).toBeInstanceOf(Date);
    expect(await listCards()).toEqual([]);
  });

  it.each([
    ["turn", { message: "One more" }],
    ["hint", undefined],
    ["finish", undefined],
  ])("POST /interviews/:id/%s on a completed session returns 409 and calls no agent", async (action, body) => {
    const { session, proposal } = await startWithProposal(proposeScorecard);
    await decide(proposal.id, "approve");
    const callsBefore = fake.calls.length;
    await expectProblem(await owner.send("POST", `/interviews/${session.id}/${action}`, body), 409);
    expect(fake.calls).toHaveLength(callsBefore);
  });

  it("rejecting marks the proposal rejected and writes nothing", async () => {
    const { session, proposal } = await startWithProposal(proposeCards);
    const decided = await decide(proposal.id, "reject");
    expect(decided).toMatchObject({ id: proposal.id, status: "rejected" });
    expect(decided.decidedAt).toBeInstanceOf(Date);
    expect(await listCards()).toEqual([]);
    expect((await detailOf(session.id)).session.status).toBe("active");
  });

  it("rejecting a scorecard leaves the session active", async () => {
    const { session, proposal } = await startWithProposal(proposeScorecard);
    await decide(proposal.id, "reject");
    expect((await detailOf(session.id)).session).toMatchObject({ status: "active", scorecard: null });
  });

  it.each([
    ["approve", "approve"],
    ["approve", "reject"],
    ["reject", "approve"],
    ["reject", "reject"],
  ] as const)("%s then %s returns 409 and changes nothing", async (first, second) => {
    const { proposal } = await startWithProposal(proposeCards);
    const decided = await decide(proposal.id, first);
    const cardsBefore = await listCards();
    await expectProblem(await owner.send("POST", `/proposals/${proposal.id}/${second}`), 409);
    expect(await listCards()).toEqual(cardsBefore);
    expect((await listProposals()).find((p) => p.id === proposal.id)).toEqual(decided);
  });

  it("GET /proposals filters by status", async () => {
    const { session, proposal: approved } = await startWithProposal(proposeCards);
    fake.script.push(reply("More cards", [proposeCards]));
    const pending = (await turn(session.id, "Again")).proposals[0]!;
    await decide(approved.id, "approve");
    expect((await listProposals("?status=pending")).map((p) => p.id)).toEqual([pending.id]);
    expect((await listProposals("?status=approved")).map((p) => p.id)).toEqual([approved.id]);
    expect((await listProposals("?status=rejected")).map((p) => p.id)).toEqual([]);
    expect((await listProposals()).map((p) => p.id).sort()).toEqual([approved.id, pending.id].sort());
  });

  it.each([["?status=bogus"], ["?status="], ["?status=PENDING"]])("GET /proposals%s returns 400 problem+json", async (query) => {
    await expectProblem(await owner.send("GET", `/proposals${query}`), 400);
  });
});

describe("daily AI caps", () => {
  const capped = { status: 429, title: "Daily AI limit reached" };

  it.each([
    ["turn", { message: "Again" }],
    ["hint", undefined],
    ["finish", undefined],
  ])("after the request cap, %s returns 429 and the agent is not called", async (action, body) => {
    await setup({ requests: 2, tokens: 1_000_000 });
    const { session } = await start();
    await turn(session.id, "Answer");
    const before = await detailOf(session.id);
    expect(await expectProblem(await owner.send("POST", `/interviews/${session.id}/${action}`, body), 429)).toMatchObject(capped);
    expect(fake.calls).toHaveLength(2);
    expect(await detailOf(session.id)).toEqual(before);
  });

  it("after the request cap, POST /interviews returns 429 and creates no session", async () => {
    await setup({ requests: 1, tokens: 1_000_000 });
    await start();
    expect(await expectProblem(await owner.send("POST", "/interviews", DSA_WEEK_3), 429)).toMatchObject(capped);
    expect(fake.calls).toHaveLength(1);
    expect(await listSessions()).toHaveLength(1);
  });

  it("the token cap blocks once today's tokens reach it", async () => {
    await setup({ requests: 100, tokens: 50 });
    fake.script.push(reply("Q1", [], 20, 10), reply("Q2", [], 20, 10));
    const { session } = await start();
    await turn(session.id, "Answer");
    await expectProblem(await owner.send("POST", `/interviews/${session.id}/turn`, { message: "Again" }), 429);
    expect(fake.calls).toHaveLength(2);
  });

  it("resets at IST midnight", async () => {
    await setup({ requests: 1, tokens: 1_000_000 });
    const { session } = await start();
    clock = new Date("2026-11-30T18:29:59.000Z");
    await expectProblem(await owner.send("POST", `/interviews/${session.id}/turn`, { message: "Late" }), 429);
    clock = new Date("2026-11-30T18:30:00.000Z");
    await turn(session.id, "Next day");
    expect(fake.calls).toHaveLength(2);
  });

  it("counts only the caller's runs", async () => {
    await setup({ requests: 1, tokens: 1_000_000 });
    await start();
    await start(other);
    expect(fake.calls).toHaveLength(2);
  });

  it("a failed run does not count toward the request cap", async () => {
    await setup({ requests: 2, tokens: 1_000_000 });
    const { session } = await start();
    fake.script.push(new AgentsUnavailableError("down"), new AgentsUnavailableError("down"));
    await expectProblem(await owner.send("POST", `/interviews/${session.id}/turn`, { message: "Answer" }), 502);
    await expectProblem(await owner.send("POST", `/interviews/${session.id}/turn`, { message: "Answer" }), 502);
    await turn(session.id, "Answer");
    await expectProblem(await owner.send("POST", `/interviews/${session.id}/turn`, { message: "Again" }), 429);
    expect(fake.calls).toHaveLength(4);
  });

  it("an AgentsCapError from the service returns 429 and records no run", async () => {
    const { session } = await start();
    const runsBefore = await ctx.db.select().from(agentRuns);
    fake.script.push(new AgentsCapError("daily AI cap reached"));
    expect(await expectProblem(await owner.send("POST", `/interviews/${session.id}/turn`, { message: "Answer" }), 429)).toMatchObject(capped);
    expect(await ctx.db.select().from(agentRuns)).toEqual(runsBefore);
    expect(await ctx.db.select().from(agentRuns).where(eq(agentRuns.status, "error"))).toEqual([]);
  });
});

describe("interview history sent to the agent", () => {
  it("with 61 prior messages, sends at most the latest 60 in order and the turn succeeds", async () => {
    const { session } = await start();
    const userId = await userIdOf(owner);
    const base = clock.getTime();
    await ctx.db.insert(mockMessages).values(
      Array.from({ length: 60 }, (_, i) => ({
        userId,
        sessionId: session.id,
        role: i % 2 === 0 ? ("user" as const) : ("model" as const),
        text: `Prior ${i + 1}`,
        createdAt: new Date(base + (i + 1) * 1000),
      })),
    );
    const prior = (await detailOf(session.id)).messages.map(({ role, text }) => ({ role, text }));
    expect(prior).toHaveLength(61);
    await turn(session.id, "Latest answer");
    const { history, message } = fake.calls.at(-1)!;
    expect(message).toBe("Latest answer");
    expect(history.length).toBeGreaterThan(0);
    expect(history.length).toBeLessThanOrEqual(60);
    expect(history).toEqual(prior.slice(-history.length));
    expect(history.at(-1)).toEqual({ role: "model", text: "Prior 60" });
  });
});

describe("agent failures and configuration", () => {
  it("AgentsUnavailableError returns 502, stores no messages and records an error run", async () => {
    const before = await start();
    fake.script.push(new AgentsUnavailableError("down"));
    const body = await expectProblem(await owner.send("POST", `/interviews/${before.session.id}/turn`, { message: "Answer" }), 502);
    expect(JSON.stringify(body)).not.toContain("down");
    expect(await detailOf(before.session.id)).toEqual(before);
    const runs = await ctx.db.select().from(agentRuns).where(eq(agentRuns.status, "error"));
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ agent: "interviewer", tokensIn: 0, tokensOut: 0 });
  });

  describe("with no agents client and no AGENTS_URL or INTERNAL_TOKEN", () => {
    beforeEach(async () => {
      vi.stubEnv("AGENTS_URL", undefined);
      vi.stubEnv("INTERNAL_TOKEN", undefined);
      ctx = await createTestApp({ now: () => clock });
      owner = await ctx.signedUp("owner@example.com");
    });

    it("POST /interviews returns 503 AI is not configured and creates nothing", async () => {
      expect(await expectProblem(await owner.send("POST", "/interviews", DSA_WEEK_3), 503)).toMatchObject({ title: "AI is not configured" });
      expect(await listSessions()).toEqual([]);
    });

    it.each([
      ["turn", { message: "Answer" }],
      ["hint", undefined],
      ["finish", undefined],
    ])("POST /interviews/:id/%s returns 503 AI is not configured", async (action, body) => {
      const [session] = await ctx.db.insert(mockSessions).values({ userId: await userIdOf(owner), roundType: "dsa", week: 3 }).returning();
      expect(await expectProblem(await owner.send("POST", `/interviews/${session!.id}/${action}`, body), 503)).toMatchObject({ title: "AI is not configured" });
    });

    it("read routes still work", async () => {
      expect(await listSessions()).toEqual([]);
      expect(await listProposals()).toEqual([]);
    });
  });
});

describe("interview routes: missing ids", () => {
  it.each([
    ["GET", "/interviews/:id", undefined],
    ["POST", "/interviews/:id/turn", { message: "Hi" }],
    ["POST", "/interviews/:id/hint", undefined],
    ["POST", "/interviews/:id/finish", undefined],
    ["POST", "/proposals/:id/approve", undefined],
    ["POST", "/proposals/:id/reject", undefined],
  ])("%s %s returns 404 for a missing or malformed id", async (method, path, body) => {
    for (const id of [MISSING_ID, "not-a-uuid"]) {
      await expectProblem(await owner.send(method, path.replace(":id", id), body), 404);
    }
    expect(fake.calls).toEqual([]);
  });
});

type Actor = "anonymous" | "forged" | "other" | "owner";
type Ids = { sessionId: string; proposalId: string };

const routes = [
  { route: "GET /interviews", method: "GET", path: () => "/interviews", body: undefined, other: 200, owner: 200 },
  { route: "POST /interviews", method: "POST", path: () => "/interviews", body: DSA_WEEK_3, other: 201, owner: 201 },
  { route: "GET /interviews/:id", method: "GET", path: ({ sessionId }: Ids) => `/interviews/${sessionId}`, body: undefined, other: 404, owner: 200 },
  { route: "POST /interviews/:id/turn", method: "POST", path: ({ sessionId }: Ids) => `/interviews/${sessionId}/turn`, body: { message: "Hijack" }, other: 404, owner: 200 },
  { route: "POST /interviews/:id/hint", method: "POST", path: ({ sessionId }: Ids) => `/interviews/${sessionId}/hint`, body: undefined, other: 404, owner: 200 },
  { route: "POST /interviews/:id/finish", method: "POST", path: ({ sessionId }: Ids) => `/interviews/${sessionId}/finish`, body: undefined, other: 404, owner: 200 },
  { route: "GET /proposals", method: "GET", path: () => "/proposals?status=pending", body: undefined, other: 200, owner: 200 },
  { route: "POST /proposals/:id/approve", method: "POST", path: ({ proposalId }: Ids) => `/proposals/${proposalId}/approve`, body: undefined, other: 404, owner: 200 },
  { route: "POST /proposals/:id/reject", method: "POST", path: ({ proposalId }: Ids) => `/proposals/${proposalId}/reject`, body: undefined, other: 404, owner: 200 },
] as const;

const actors: Actor[] = ["anonymous", "forged", "other", "owner"];

describe("interview authz matrix", () => {
  it.each(
    routes.flatMap((row) =>
      actors.map((actor) => ({ ...row, actor, expected: actor === "anonymous" || actor === "forged" ? 401 : row[actor] })),
    ),
  )("$route as $actor returns $expected", async ({ method, path, body, actor, expected }) => {
    fake.script.push(reply("Opening", [proposeCards]));
    const before = await start();
    const ids = { sessionId: before.session.id, proposalId: before.proposals[0]!.id };
    const callsBefore = fake.calls.length;
    const caller = actor === "owner" ? owner : actor === "other" ? other : ctx.client();
    const forged = actor === "forged" ? { cookie: "better-auth.session_token=forged.value" } : {};
    const res = await caller.send(method, path(ids), body, forged);
    if (expected >= 400) {
      await expectProblem(res, expected);
      expect(fake.calls).toHaveLength(callsBefore);
    } else expect(res.status).toBe(expected);
    if (actor !== "owner") {
      expect(await detailOf(before.session.id)).toEqual(before);
      expect(await listCards()).toEqual([]);
    }
    if (actor === "other" && expected === 200 && method === "GET") {
      const body = (await res.json()) as unknown[];
      expect(body).toEqual([]);
    }
  });
});
