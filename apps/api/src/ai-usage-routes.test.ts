import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiUsage } from "@pgt/contracts";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";
import { AgentsUnavailableError, type AgentsClient } from "./modules/interview/index.js";

const LIMITS = { requests: 50, tokens: 100000 };

type TurnReply = Awaited<ReturnType<AgentsClient["turn"]>>;

const reply = (tokensIn: number, tokensOut: number): TurnReply => ({ text: "Ok", proposals: [], usage: { tokensIn, tokensOut, model: "gemini-2.5-flash" } });

let clock: Date;
let script: (TurnReply | Error)[];
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: TestClient;
let other: TestClient;

const agents: AgentsClient = {
  turn: async () => {
    const next = script.shift() ?? reply(0, 0);
    if (next instanceof Error) throw next;
    return next;
  },
};

const setup = async (aiLimits?: typeof LIMITS) => {
  script = [];
  ctx = await createTestApp({ now: () => clock, agents, ...(aiLimits ? { aiLimits } : {}) });
  owner = await ctx.signedUp("owner@example.com");
  other = await ctx.signedUp("other@example.com");
};

beforeEach(async () => {
  clock = new Date("2026-11-30T06:00:00.000Z");
  await setup(LIMITS);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const coachRun = async (at: string, next: TurnReply | Error, user: TestClient = owner) => {
  clock = new Date(at);
  script.push(next);
  await user.send("POST", "/coach/guitar_coach/turn", { message: "Hi" });
};

const interviewRun = async (at: string, next: TurnReply) => {
  clock = new Date(at);
  script.push(next);
  expect((await owner.send("POST", "/interviews", { roundType: "dsa", week: 3 })).status).toBe(201);
};

const seed = async () => {
  await coachRun("2026-10-20T04:00:00.000Z", reply(900, 100));
  await interviewRun("2026-11-28T04:00:00.000Z", reply(100, 20));
  await coachRun("2026-11-29T18:00:00.000Z", reply(30, 10));
  await coachRun("2026-11-29T19:00:00.000Z", reply(10, 5));
  await coachRun("2026-11-30T04:00:00.000Z", new AgentsUnavailableError("down"));
  await coachRun("2026-11-30T05:00:00.000Z", reply(200, 50));
  await coachRun("2026-11-30T05:30:00.000Z", reply(7, 3), other);
  clock = new Date("2026-11-30T06:00:00.000Z");
};

const usage = async (query = "?days=30", user: TestClient = owner) => {
  const res = await user.send("GET", `/ai/usage${query}`);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/json");
  return AiUsage.parse(await res.json());
};

const nonZero = (days: AiUsage["byDay"]) => days.filter((d) => d.requests > 0 || d.tokens > 0);
const byName = (agents: AiUsage["byAgent"]) => [...agents].sort((a, b) => a.agent.localeCompare(b.agent));

describe("GET /ai/usage", () => {
  it("a new user has zero usage, the caps and 30 zero-filled days ending today IST, oldest first", async () => {
    const body = await usage();
    expect(body.today).toEqual({ requests: 0, tokens: 0, limits: LIMITS });
    expect(body.byDay).toHaveLength(30);
    expect(body.byDay[0]).toEqual({ date: "2026-11-01", requests: 0, tokens: 0 });
    expect(body.byDay[29]).toEqual({ date: "2026-11-30", requests: 0, tokens: 0 });
    expect(body.byAgent).toEqual([]);
  });

  it("counts today's runs by IST day, errors as requests with no tokens, and excludes other users", async () => {
    await seed();
    expect((await usage()).today).toEqual({ requests: 3, tokens: 265, limits: LIMITS });
  });

  it("byDay sums requests and tokens per IST day", async () => {
    await seed();
    expect(nonZero((await usage()).byDay)).toEqual([
      { date: "2026-11-28", requests: 1, tokens: 120 },
      { date: "2026-11-29", requests: 1, tokens: 40 },
      { date: "2026-11-30", requests: 3, tokens: 265 },
    ]);
  });

  it.each([
    ["30 days", "?days=30", [["guitar_coach", 4, 305], ["interviewer", 1, 120]]],
    ["90 days", "?days=90", [["guitar_coach", 5, 1305], ["interviewer", 1, 120]]],
    ["1 day", "?days=1", [["guitar_coach", 3, 265]]],
  ] as const)("byAgent over %s counts only that window", async (_label, query, expected) => {
    await seed();
    expect(byName((await usage(query)).byAgent)).toEqual(expected.map(([agent, requests, tokens]) => ({ agent, requests, tokens })));
  });

  it.each([
    ["no days", "", 30, "2026-11-01"],
    ["days=1", "?days=1", 1, "2026-11-30"],
    ["days=7", "?days=7", 7, "2026-11-24"],
    ["days=90", "?days=90", 90, "2026-09-02"],
  ])("%s returns that many days, oldest first", async (_label, query, count, first) => {
    const days = (await usage(query)).byDay;
    expect(days).toHaveLength(count);
    expect(days[0]!.date).toBe(first);
    expect(days.at(-1)!.date).toBe("2026-11-30");
  });

  it("just after IST midnight the new day is today", async () => {
    await seed();
    clock = new Date("2026-11-30T18:31:00.000Z");
    const body = await usage("?days=2");
    expect(body.today).toMatchObject({ requests: 0, tokens: 0 });
    expect(body.byDay).toEqual([
      { date: "2026-11-30", requests: 3, tokens: 265 },
      { date: "2026-12-01", requests: 0, tokens: 0 },
    ]);
  });

  it("another user sees only their own run", async () => {
    await seed();
    const theirs = await usage("?days=30", other);
    expect(theirs.today).toMatchObject({ requests: 1, tokens: 10 });
    expect(theirs.byAgent).toEqual([{ agent: "guitar_coach", requests: 1, tokens: 10 }]);
  });

  it("without aiLimits reports the env defaults", async () => {
    vi.stubEnv("AI_DAILY_REQUESTS", undefined);
    vi.stubEnv("AI_DAILY_TOKENS", undefined);
    await setup(undefined);
    expect((await usage()).today.limits).toEqual({ requests: 40, tokens: 200000 });
  });

  it.each([["?days=0"], ["?days=91"], ["?days=-1"], ["?days=1.5"], ["?days=abc"], ["?days="]])("%s returns 400", async (query) => {
    await expectProblem(await owner.send("GET", `/ai/usage${query}`), 400);
  });

  it.each([
    ["anonymous", {}],
    ["forged", { cookie: "better-auth.session_token=forged.value" }],
  ])("as %s returns 401", async (_label, headers) => {
    await expectProblem(await ctx.client().send("GET", "/ai/usage?days=30", undefined, headers), 401);
  });
});
