import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { Card, GuitarExercise, InsightsCharts, InsightsSummary, SundayReport, Task, TodayResponse, Track, type Scorecard } from "@pgt/contracts";
import { cards, mockSessions, users } from "./db/schema";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";

const DAY = "2026-11-30";
const START_HOURS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

let clock: Date;
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: TestClient;
let other: TestClient;
let ownerTrack: string;
let otherTrack: string;

const at = (isoDate: string) => {
  clock = new Date(`${isoDate}T04:00:00.000Z`);
};

const createTrack = async (user: TestClient) => {
  const res = await user.send("POST", "/tracks", { name: "DSA", template: "course", color: "azure" });
  expect(res.status).toBe(201);
  return Track.parse(await res.json()).id;
};

beforeEach(async () => {
  at(DAY);
  ctx = await createTestApp({ now: () => clock });
  owner = await ctx.signedUp("owner@example.com");
  other = await ctx.signedUp("other@example.com");
  ownerTrack = await createTrack(owner);
  otherTrack = await createTrack(other);
});

const trackOf = (user: TestClient) => (user === owner ? ownerTrack : otherTrack);

const addTask = async (user: TestClient, plannedDate: string, minutes: number, startLocal?: string) => {
  const res = await user.send("POST", "/tasks", { trackId: trackOf(user), plannedDate, minutes, title: "Block", ...(startLocal ? { startLocal } : {}) });
  expect(res.status).toBe(201);
  return Task.parse(await res.json());
};

const doneOn = async (user: TestClient, date: string, minutes: number, startLocal?: string) => {
  at(date);
  const task = await addTask(user, date, minutes, startLocal);
  const res = await user.send("POST", `/tasks/${task.id}/complete`);
  expect(res.status).toBe(200);
  at(DAY);
  return task;
};

const addRestDay = async (user: TestClient, date: string, status = 201) => {
  const res = await user.send("POST", "/rest-days", { date });
  expect(res.status).toBe(status);
  expect(await res.json()).toEqual({ date });
};

const listRestDays = async (user: TestClient = owner) => {
  const res = await user.send("GET", "/rest-days");
  expect(res.status).toBe(200);
  return (await res.json()) as { date: string }[];
};

const createCard = async (user: TestClient, topic: string, on: string) => {
  at(on);
  const res = await user.send("POST", "/cards", { topic, front: `${topic} question`, back: "Answer" });
  expect(res.status).toBe(201);
  at(DAY);
  return Card.parse(await res.json());
};

const reviewOn = async (user: TestClient, id: string, grade: "pass" | "miss", on: string) => {
  at(on);
  const res = await user.send("POST", `/cards/${id}/review`, { grade });
  expect(res.status).toBe(200);
  at(DAY);
};

const createExercise = async (user: TestClient) => {
  const res = await user.send("POST", "/guitar/exercises", { name: "Spider walk", kind: "technique", targetBpm: 160 });
  expect(res.status).toBe(201);
  return GuitarExercise.parse(await res.json()).id;
};

const tempoOn = async (user: TestClient, exerciseId: string, bpm: number, clean: boolean, on: string) => {
  at(on);
  const res = await user.send("POST", `/guitar/exercises/${exerciseId}/tempo`, { bpm, clean });
  expect(res.status).toBe(201);
  at(DAY);
};

const criterion = (score: number) => ({ score, evidence: "Seen in the session" });

const scorecardOf = (scores: number[]): Scorecard => ({
  criteria: {
    correctness: criterion(scores[0]!),
    problem_solving: criterion(scores[1]!),
    communication: criterion(scores[2]!),
    depth: criterion(scores[3]!),
    hint_handling: criterion(scores[4]!),
  },
  signal: "borderline",
  gaps: [
    { topic: "Union find", relearn: "Week 4" },
    { topic: "Heaps", relearn: "Week 2" },
    { topic: "Tries", relearn: "Week 5" },
  ],
  model_answers: [],
  flashcards: [
    { front: "Q1", back: "A1" },
    { front: "Q2", back: "A2" },
    { front: "Q3", back: "A3" },
  ],
});

const userIdOf = async (email: string) => {
  const [row] = await ctx.db.select({ id: users.id }).from(users).where(eq(users.email, email));
  return row!.id;
};

const insertMock = async (email: string, completedAt: string | null, scores: number[] = [4, 3, 5, 2, 3]) =>
  ctx.db.insert(mockSessions).values({
    userId: await userIdOf(email),
    roundType: "dsa",
    week: 1,
    status: completedAt ? "completed" : "active",
    scorecard: completedAt ? scorecardOf(scores) : null,
    createdAt: new Date(completedAt ?? `${DAY}T04:00:00.000Z`),
    completedAt: completedAt ? new Date(completedAt) : null,
  });

const summaryOf = async (user: TestClient = owner, query = `?date=${DAY}`) => {
  const res = await user.send("GET", `/insights/summary${query}`);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/json");
  return InsightsSummary.parse(await res.json());
};

const chartsOf = async (user: TestClient = owner, query = `?date=${DAY}`) => {
  const res = await user.send("GET", `/insights/charts${query}`);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/json");
  return InsightsCharts.parse(await res.json());
};

const reportOf = async (user: TestClient = owner, query = "?week=2026-11-29") => {
  const res = await user.send("GET", `/insights/report${query}`);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/json");
  return SundayReport.parse(await res.json());
};

const steadyFortnight = async (user: TestClient, minutes = 60) => {
  for (let i = 16; i <= 29; i += 1) await doneOn(user, `2026-11-${i}`, minutes);
};

describe("GET /insights/summary", () => {
  it("a new user has no streak, no forecast, no recall and no insights", async () => {
    expect(await summaryOf()).toEqual({
      forecast: { pace: 0, finish: null, early: null, late: null, goal: "2027-07-25", daysAhead: null },
      streak: { current: 0, longest: 0, freezes: 0, atRisk: true, states: expect.any(Array) },
      revision: { due: 0, overdue: 0, recall30d: null, byTopic: [] },
      insights: [],
    });
  });

  it("counts the streak from completed tasks and clears atRisk once today is done", async () => {
    for (const date of ["2026-11-27", "2026-11-28", "2026-11-29"]) await doneOn(owner, date, 45);
    const before = await summaryOf();
    expect(before.streak).toMatchObject({ current: 3, longest: 3, atRisk: true });
    expect(before.insights).toContainEqual({ type: "streak_at_risk", severity: "warn", data: { current: 3 } });
    await doneOn(owner, DAY, 30);
    const after = await summaryOf();
    expect(after.streak).toMatchObject({ current: 4, longest: 4, atRisk: false });
    expect(after.insights.map((i) => i.type)).not.toContain("streak_at_risk");
  });

  it("an open task does not count toward the streak", async () => {
    await addTask(owner, "2026-11-29", 120);
    expect((await summaryOf()).streak.current).toBe(0);
  });

  it("a rest day on Sat 11-28 bridges the streak", async () => {
    await doneOn(owner, "2026-11-27", 45);
    await addRestDay(owner, "2026-11-28");
    await doneOn(owner, "2026-11-29", 45);
    const { streak } = await summaryOf();
    expect(streak.current).toBe(3);
    expect(streak.states).toContainEqual({ date: "2026-11-28", state: "rest" });
  });

  it.each([
    ["no rest days", [], "2026-12-10", 227],
    ["rest on Sat 12-05 and Sun 12-06", ["2026-12-05", "2026-12-06"], "2026-12-12", 225],
  ])("forecasts from 14 steady days and open minutes with %s", async (_label, restDays, finish, daysAhead) => {
    await steadyFortnight(owner);
    await addTask(owner, "2026-12-01", 590);
    for (const date of restDays) await addRestDay(owner, date);
    const { forecast } = await summaryOf();
    expect(forecast.pace).toBeCloseTo(60, 6);
    expect(forecast).toMatchObject({ finish, goal: "2027-07-25", daysAhead });
  });

  it("raises behind_goal when the forecast lands after the goal", async () => {
    await steadyFortnight(owner, 2);
    await addTask(owner, "2026-12-01", 599);
    const summary = await summaryOf();
    expect(summary.forecast).toMatchObject({ finish: "2027-09-26", daysAhead: -63 });
    expect(summary.insights).toContainEqual({ type: "behind_goal", severity: "warn", data: { daysBehind: 63 } });
  });

  it("reports due, overdue and 30-day recall from card reviews", async () => {
    const passed = await createCard(owner, "Graphs", "2026-11-28");
    const missed = await createCard(owner, "Graphs", "2026-11-28");
    await createCard(owner, "Heaps", "2026-11-28");
    await reviewOn(owner, passed.id, "pass", "2026-11-29");
    await reviewOn(owner, missed.id, "miss", "2026-11-29");
    expect((await summaryOf()).revision).toEqual({
      due: 1,
      overdue: 1,
      recall30d: 0.5,
      byTopic: [{ topic: "Graphs", recall: 0.5, reviews: 2 }],
    });
  });

  it("raises cards_overdue above 10 overdue cards", async () => {
    for (let i = 0; i < 11; i += 1) await createCard(owner, "Graphs", "2026-11-20");
    const summary = await summaryOf();
    expect(summary.revision.overdue).toBe(11);
    expect(summary.insights).toContainEqual({ type: "cards_overdue", severity: "warn", data: { overdue: 11 } });
  });

  it.each([
    ["UTC morning", "2026-11-30T04:00:00.000Z", false],
    ["IST midnight", "2026-11-30T18:30:00.000Z", true],
  ])("without a date uses IST today: %s -> atRisk %s", async (_label, now, atRisk) => {
    await doneOn(owner, DAY, 45);
    clock = new Date(now);
    expect((await summaryOf(owner, "")).streak).toMatchObject({ current: 1, atRisk });
  });
});

describe("GET /insights/charts", () => {
  it("a new user gets empty charts", async () => {
    expect(await chartsOf()).toEqual({
      planVsActual: [],
      mockTrend: [],
      skillRadar: [],
      timePatterns: { buckets: START_HOURS.map((startHour) => ({ startHour, minutes: 0 })), bestWindow: null },
      constellation: [],
    });
  });

  it("time patterns count completed timed tasks in 2-hour buckets", async () => {
    await doneOn(owner, "2026-11-28", 45, "07:30");
    await doneOn(owner, "2026-11-29", 30, "06:00");
    await doneOn(owner, "2026-11-29", 20, "21:00");
    await doneOn(owner, "2026-11-29", 90);
    await addTask(owner, DAY, 120, "13:00");
    const { timePatterns } = await chartsOf();
    expect(timePatterns.buckets.find((b) => b.startHour === 6)?.minutes).toBe(75);
    expect(timePatterns.buckets.find((b) => b.startHour === 20)?.minutes).toBe(20);
    expect(timePatterns.buckets.find((b) => b.startHour === 12)?.minutes).toBe(0);
    expect(timePatterns.bestWindow).toEqual({ startHour: 6, endHour: 8 });
  });

  it("plan vs actual has one row per seeded week and counts done minutes", async () => {
    expect((await owner.send("POST", "/plan/seed")).status).toBe(201);
    const today = await owner.send("GET", `/today?date=${DAY}`);
    const first = TodayResponse.parse(await today.json()).tasks[0]!;
    expect((await owner.send("POST", `/tasks/${first.id}/complete`)).status).toBe(200);
    const { planVsActual } = await chartsOf();
    expect(planVsActual.map((w) => w.weekNo)).toEqual(Array.from({ length: 34 }, (_, i) => i + 1));
    expect(planVsActual[0]!.plannedMin).toBeGreaterThan(0);
    expect(planVsActual[0]!.doneMin).toBe(first.minutes);
    expect(planVsActual[1]!.doneMin).toBe(0);
  });

  it("mock trend and skill radar use completed mocks only", async () => {
    await insertMock("owner@example.com", "2026-11-27T04:00:00.000Z", [4, 3, 5, 2, 3]);
    await insertMock("owner@example.com", null);
    const { mockTrend, skillRadar } = await chartsOf();
    expect(mockTrend).toEqual([{ date: "2026-11-27", score: 3.4 }]);
    expect(skillRadar).toEqual([
      { criterion: "correctness", score: 4 },
      { criterion: "problem_solving", score: 3 },
      { criterion: "communication", score: 5 },
      { criterion: "depth", score: 2 },
      { criterion: "hint_handling", score: 3 },
    ]);
  });

  it("constellation marks a monthly topic with high recall as mastered", async () => {
    const graphs = await createCard(owner, "Graphs", "2026-11-20");
    const heaps = await createCard(owner, "Heaps", "2026-11-20");
    await ctx.db.update(cards).set({ step: 4, pool: "monthly", dueOn: "2026-11-29" }).where(eq(cards.id, graphs.id));
    await reviewOn(owner, graphs.id, "pass", "2026-11-29");
    await reviewOn(owner, heaps.id, "pass", "2026-11-29");
    const { constellation } = await chartsOf();
    expect(constellation.map(({ topic, mastered }) => ({ topic, mastered }))).toEqual([
      { topic: "Graphs", mastered: true },
      { topic: "Heaps", mastered: false },
    ]);
  });
});

describe("GET /insights/report", () => {
  it("sums Mon 11-23 to Sun 11-29 for ?week=2026-11-29", async () => {
    await doneOn(owner, "2026-11-22", 100);
    await doneOn(owner, "2026-11-23", 60);
    await doneOn(owner, "2026-11-27", 45);
    await addRestDay(owner, "2026-11-28");
    await doneOn(owner, "2026-11-29", 30);
    await doneOn(owner, DAY, 200);
    const card = await createCard(owner, "Graphs", "2026-11-20");
    await reviewOn(owner, card.id, "pass", "2026-11-22");
    await reviewOn(owner, card.id, "pass", "2026-11-23");
    await reviewOn(owner, card.id, "miss", "2026-11-25");
    await reviewOn(owner, card.id, "pass", "2026-11-29");
    await reviewOn(owner, card.id, "miss", DAY);
    const exercise = await createExercise(owner);
    await tempoOn(owner, exercise, 100, true, "2026-11-22");
    await tempoOn(owner, exercise, 90, true, "2026-11-24");
    await tempoOn(owner, exercise, 120, false, "2026-11-26");
    await tempoOn(owner, exercise, 130, true, DAY);
    await insertMock("owner@example.com", "2026-11-24T05:00:00.000Z");
    await insertMock("owner@example.com", "2026-11-29T19:00:00.000Z");
    const report = await reportOf();
    expect(report).toMatchObject({
      week: { start: "2026-11-23", end: "2026-11-29" },
      doneMin: 135,
      plannedMin: 135,
      streak: 3,
      cardsReviewed: 3,
      mocks: 1,
      bestBpm: 90,
    });
    expect(report.recall).toBeCloseTo(2 / 3, 6);
  });

  it.each([
    ["Mon 11-30", "2026-11-30", "2026-11-29"],
    ["Sat 12-05", "2026-12-05", "2026-11-29"],
    ["Sun 12-06", "2026-12-06", "2026-12-06"],
  ])("without ?week on %s defaults to the Sunday on or before (%s -> %s)", async (_label, today, sunday) => {
    at(today);
    expect((await reportOf(owner, "")).week.end).toBe(sunday);
  });

  it.each([["Mon 2026-11-30", "2026-11-30"], ["Sat 2026-11-28", "2026-11-28"], ["an impossible date", "2026-02-30"], ["a word", "sunday"], ["empty", ""]])(
    "?week=%s returns 400 problem+json",
    async (_label, week) => {
      await expectProblem(await owner.send("GET", `/insights/report?week=${week}`), 400);
    },
  );
});

describe("insights: bad dates", () => {
  it.each([
    ["/insights/summary?date=tomorrow"],
    ["/insights/summary?date=2026-02-30"],
    ["/insights/summary?date="],
    ["/insights/charts?date=30-11-2026"],
    ["/insights/charts?date=2026-13-01"],
  ])("GET %s returns 400 problem+json", async (path) => {
    await expectProblem(await owner.send("GET", path), 400);
  });
});

describe("rest days", () => {
  it("POST /rest-days returns 201 first and 200 for the same date, stored once", async () => {
    await addRestDay(owner, "2026-12-05", 201);
    await addRestDay(owner, "2026-12-05", 200);
    expect(await listRestDays()).toEqual([{ date: "2026-12-05" }]);
  });

  it("GET /rest-days lists the caller's dates oldest first", async () => {
    await addRestDay(owner, "2026-12-13");
    await addRestDay(owner, "2026-12-05");
    await addRestDay(other, "2026-12-06");
    expect(await listRestDays()).toEqual([{ date: "2026-12-05" }, { date: "2026-12-13" }]);
    expect(await listRestDays(other)).toEqual([{ date: "2026-12-06" }]);
  });

  it("DELETE /rest-days/:date returns 204, removes it, then 404", async () => {
    await addRestDay(owner, "2026-12-05");
    await addRestDay(owner, "2026-12-06");
    const res = await owner.send("DELETE", "/rest-days/2026-12-05");
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(await listRestDays()).toEqual([{ date: "2026-12-06" }]);
    await expectProblem(await owner.send("DELETE", "/rest-days/2026-12-05"), 404);
  });

  it.each([["2026-12-07"], ["2026-02-30"], ["not-a-date"]])("DELETE /rest-days/%s that is not set returns 404", async (date) => {
    await addRestDay(owner, "2026-12-05");
    await expectProblem(await owner.send("DELETE", `/rest-days/${date}`), 404);
    expect(await listRestDays()).toEqual([{ date: "2026-12-05" }]);
  });

  it.each([
    ["an impossible date", { date: "2026-02-30" }],
    ["a day-first date", { date: "05-12-2026" }],
    ["a word", { date: "saturday" }],
    ["missing date", {}],
    ["a bare string", "2026-12-05"],
    ["malformed JSON", "{not json"],
    ["no body", undefined],
  ])("POST /rest-days with %s returns 400 and stores nothing", async (_label, body) => {
    await expectProblem(await owner.send("POST", "/rest-days", body), 400);
    expect(await listRestDays()).toEqual([]);
  });
});

describe("insights: another user's data is never counted", () => {
  const seedOwner = async () => {
    await doneOn(owner, "2026-11-23", 60, "07:00");
    await doneOn(owner, "2026-11-27", 45);
    await addRestDay(owner, "2026-11-28");
    await doneOn(owner, "2026-11-29", 30);
    await addTask(owner, "2026-12-01", 590);
    const card = await createCard(owner, "Graphs", "2026-11-20");
    await reviewOn(owner, card.id, "pass", "2026-11-24");
    const exercise = await createExercise(owner);
    await tempoOn(owner, exercise, 90, true, "2026-11-24");
  };

  const seedOther = async () => {
    for (let i = 16; i <= 30; i += 1) await doneOn(other, `2026-11-${i}`, 120, "21:00");
    await addRestDay(other, "2026-11-26");
    await addRestDay(other, "2026-12-05");
    await addTask(other, "2026-12-02", 600);
    const card = await createCard(other, "Heaps", "2026-11-20");
    await ctx.db.update(cards).set({ step: 4, pool: "monthly" }).where(eq(cards.id, card.id));
    await reviewOn(other, card.id, "miss", "2026-11-24");
    await reviewOn(other, card.id, "miss", "2026-11-25");
    for (let i = 0; i < 12; i += 1) await createCard(other, "Tries", "2026-11-01");
    const exercise = await createExercise(other);
    await tempoOn(other, exercise, 150, true, "2026-11-25");
    await insertMock("other@example.com", "2026-11-25T04:00:00.000Z", [1, 1, 1, 1, 1]);
  };

  it.each([
    ["summary", () => summaryOf()],
    ["charts", () => chartsOf()],
    ["report", () => reportOf()],
  ] as const)("the owner's %s is identical before and after the other user logs activity", async (_label, read) => {
    await seedOwner();
    const before = await read();
    await seedOther();
    expect(await read()).toEqual(before);
  });

  it("the other user's summary reflects only their own data", async () => {
    await seedOwner();
    await seedOther();
    const summary = await summaryOf(other);
    expect(summary.streak.current).toBe(15);
    expect(summary.revision).toMatchObject({ overdue: 13, recall30d: 0 });
    expect(summary.revision.byTopic.map((t) => t.topic)).toEqual(["Heaps"]);
  });
});

type Actor = "anonymous" | "forged" | "other" | "owner";

const routes = [
  { route: "GET /insights/summary", method: "GET", path: `/insights/summary?date=${DAY}`, body: undefined, other: 200, owner: 200 },
  { route: "GET /insights/charts", method: "GET", path: `/insights/charts?date=${DAY}`, body: undefined, other: 200, owner: 200 },
  { route: "GET /insights/report", method: "GET", path: "/insights/report?week=2026-11-29", body: undefined, other: 200, owner: 200 },
  { route: "GET /rest-days", method: "GET", path: "/rest-days", body: undefined, other: 200, owner: 200 },
  { route: "POST /rest-days", method: "POST", path: "/rest-days", body: { date: "2026-12-12" }, other: 201, owner: 201 },
  { route: "DELETE /rest-days/:date", method: "DELETE", path: "/rest-days/2026-12-05", body: undefined, other: 404, owner: 204 },
] as const;

const actors: Actor[] = ["anonymous", "forged", "other", "owner"];

describe("insights authz matrix", () => {
  it.each(
    routes.flatMap((row) =>
      actors.map((actor) => ({ ...row, actor, expected: actor === "anonymous" || actor === "forged" ? 401 : row[actor] })),
    ),
  )("$route as $actor returns $expected", async ({ method, path, body, actor, expected }) => {
    await addRestDay(owner, "2026-12-05");
    await doneOn(owner, "2026-11-29", 45);
    const caller = actor === "owner" ? owner : actor === "other" ? other : ctx.client();
    const forged = actor === "forged" ? { cookie: "better-auth.session_token=forged.value" } : {};
    const res = await caller.send(method, path, body, forged);
    if (expected >= 400) await expectProblem(res, expected);
    else expect(res.status).toBe(expected);
    if (actor !== "owner") {
      expect(await listRestDays()).toEqual([{ date: "2026-12-05" }]);
      expect((await summaryOf()).streak.current).toBe(1);
    }
    if (actor === "other" && method === "GET" && path === "/rest-days") expect(await res.json()).toEqual([]);
    if (actor === "other" && method === "GET" && path.startsWith("/insights/summary")) {
      expect(InsightsSummary.parse(await res.json()).streak.current).toBe(0);
    }
  });
});
