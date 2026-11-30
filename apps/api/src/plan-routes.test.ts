import { beforeEach, describe, expect, it } from "vitest";
import { PlanResponse, RescheduleResponse, TodayResponse } from "@pgt/contracts";
import { tasks } from "./db/schema";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";

let clock: Date;
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: TestClient;

beforeEach(async () => {
  clock = new Date("2026-11-30T04:00:00.000Z");
  ctx = await createTestApp({ now: () => clock });
  owner = await ctx.signedUp("owner@example.com");
});

const seed = async () => {
  const res = await owner.send("POST", "/plan/seed");
  expect(res.status).toBe(201);
  return PlanResponse.parse(await res.json());
};

const todayOf = async (date: string) => TodayResponse.parse(await (await owner.send("GET", `/today?date=${date}`)).json());

describe("plan routes", () => {
  it("POST /plan/seed returns 201 first and 200 once seeded", async () => {
    const first = await seed();
    const again = await owner.send("POST", "/plan/seed");
    expect(again.status).toBe(200);
    expect(PlanResponse.parse(await again.json()).plan.id).toBe(first.plan.id);
  });

  it("GET /plan returns phases, 34 weeks, checkpoints and progress", async () => {
    await seed();
    const res = await owner.send("GET", "/plan");
    expect(res.status).toBe(200);
    const view = PlanResponse.parse(await res.json());
    expect(view.phases.map((p) => p.name)).toEqual(["AI engineering", "DSA, backend, design", "Depth and project", "Interview sprint"]);
    expect(view.weeks).toHaveLength(34);
    expect(view.checkpoints).toHaveLength(4);
    expect(view.progress).toMatchObject({ doneTasks: 0 });
  });

  it("GET /plan before seeding returns 404 problem+json", async () => {
    await expectProblem(await owner.send("GET", "/plan"), 404);
  });

  it.each([
    ["a bad date", { date: "2026-13-01" }],
    ["a non-object body", ["2026-12-01"]],
  ])("POST /plan/reschedule with %s returns 400 problem+json", async (_label, body) => {
    await expectProblem(await owner.send("POST", "/plan/reschedule", body), 400);
  });

  it("POST /plan/reschedule without a body uses IST today from the clock", async () => {
    await seed();
    clock = new Date("2026-11-30T18:30:00.000Z");
    const res = await owner.send("POST", "/plan/reschedule");
    expect(res.status).toBe(200);
    expect(RescheduleResponse.parse(await res.json()).moved).toBeGreaterThan(0);
    expect((await todayOf("2026-11-30")).tasks).toEqual([]);
  });
});

describe("M2 acceptance", () => {
  it("after seed, Today on 2026-11-30 shows Week 1 Phase 1 blocks totalling 120 minutes", async () => {
    await seed();
    const today = await todayOf("2026-11-30");
    expect(today.tasks.map((t) => [t.title, t.minutes])).toEqual([
      ["Recall", 10],
      ["AI course", 75],
      ["Notes", 5],
      ["Google Skills", 30],
    ]);
    expect(today.totals.plannedMinutes).toBe(120);
  });

  it("a missed 2026-11-30 moves forward on reschedule without any day exceeding capacity", async () => {
    await seed();
    const missed = (await todayOf("2026-11-30")).tasks;
    const res = await owner.send("POST", "/plan/reschedule", { date: "2026-12-01" });
    expect(res.status).toBe(200);
    expect(RescheduleResponse.parse(await res.json()).moved).toBeGreaterThan(0);
    expect((await todayOf("2026-11-30")).tasks).toEqual([]);
    const moved = await todayOf("2026-12-01");
    expect(moved.tasks.map((t) => t.id)).toEqual(missed.map((t) => t.id));
    expect(moved.tasks.every((t) => t.originalDate === "2026-11-30")).toBe(true);
    const rows = await ctx.db.select().from(tasks);
    const perDay = rows.reduce<Record<string, number>>((acc, t) => ({ ...acc, [t.plannedDate]: (acc[t.plannedDate] ?? 0) + t.minutes }), {});
    expect(Object.values(perDay).every((m) => m <= 120)).toBe(true);
    expect(rows.filter((t) => t.originalDate !== null).every((t) => t.plannedDate > t.originalDate!)).toBe(true);
  });
});
