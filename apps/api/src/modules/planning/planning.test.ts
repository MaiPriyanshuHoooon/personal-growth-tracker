import { beforeEach, describe, expect, it } from "vitest";
import { and, eq, isNotNull } from "drizzle-orm";
import { createTestDb } from "../../db/test-db";
import { planWeeks, plans, restDays, tasks, users } from "../../db/schema";
import { createTracksService } from "../tracks/index";
import { createPlanningService } from "./index";

const ALICE = "user-alice";
const BOB = "user-bob";

type Db = Awaited<ReturnType<typeof createTestDb>>;
let db: Db;
let planning: ReturnType<typeof createPlanningService>;

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(users).values([
    { id: ALICE, name: "Alice", email: "alice@example.com" },
    { id: BOB, name: "Bob", email: "bob@example.com" },
  ]);
  planning = createPlanningService(db);
});

const minutesByDay = async (userId: string) => {
  const rows = await db.select().from(tasks).where(eq(tasks.userId, userId));
  return rows.reduce<Record<string, number>>((acc, t) => ({ ...acc, [t.plannedDate]: (acc[t.plannedDate] ?? 0) + t.minutes }), {});
};

describe("planning service: seedRoadmap", () => {
  it("creates tracks, plan, weeks and daily tasks once", async () => {
    expect((await planning.seedRoadmap(ALICE)).created).toBe(true);
    const names = (await createTracksService(db).listTracks(ALICE)).map((t) => t.name).sort();
    expect(names).toEqual(["AI engineering", "Backend", "DSA", "Guitar", "Lead", "Rhythm", "System design"]);
    expect(await db.select().from(plans).where(eq(plans.userId, ALICE))).toHaveLength(1);
    expect(await db.select().from(planWeeks).where(eq(planWeeks.userId, ALICE))).toHaveLength(34);
    const days = await minutesByDay(ALICE);
    expect(Object.keys(days)).toHaveLength(238);
    expect(days["2026-11-30"]).toBe(120);
    const linked = await db.select().from(tasks).where(and(eq(tasks.userId, ALICE), isNotNull(tasks.planWeekId)));
    expect(linked.length).toBe((await db.select().from(tasks).where(eq(tasks.userId, ALICE))).length);
  });

  it("nests Rhythm and Lead under Guitar", async () => {
    await planning.seedRoadmap(ALICE);
    const list = await createTracksService(db).listTracks(ALICE);
    const guitar = list.find((t) => t.name === "Guitar")!;
    expect(list.filter((t) => t.parentId === guitar.id).map((t) => t.name).sort()).toEqual(["Lead", "Rhythm"]);
  });

  it("is idempotent", async () => {
    await planning.seedRoadmap(ALICE);
    const before = (await db.select().from(tasks).where(eq(tasks.userId, ALICE))).length;
    expect((await planning.seedRoadmap(ALICE)).created).toBe(false);
    expect(await db.select().from(tasks).where(eq(tasks.userId, ALICE))).toHaveLength(before);
    expect(await createTracksService(db).listTracks(ALICE)).toHaveLength(7);
    expect(await db.select().from(plans).where(eq(plans.userId, ALICE))).toHaveLength(1);
  });

  it("reuses existing top-level tracks with the same name", async () => {
    await createTracksService(db).createTrack(ALICE, { name: "DSA", template: "skill", color: "spruce" });
    await planning.seedRoadmap(ALICE);
    expect((await createTracksService(db).listTracks(ALICE)).filter((t) => t.name === "DSA")).toHaveLength(1);
  });

  it("only touches the caller's data", async () => {
    await planning.seedRoadmap(ALICE);
    expect(await createTracksService(db).listTracks(BOB)).toEqual([]);
    expect(await db.select().from(tasks).where(eq(tasks.userId, BOB))).toEqual([]);
    expect(await planning.getPlan(BOB)).toBeNull();
  });
});

describe("planning service: getPlan", () => {
  it("returns phases, weeks, checkpoints and progress", async () => {
    await planning.seedRoadmap(ALICE);
    const [first] = await db.select().from(tasks).where(and(eq(tasks.userId, ALICE), eq(tasks.plannedDate, "2026-11-30")));
    await db.update(tasks).set({ status: "done" }).where(eq(tasks.id, first!.id));
    const view = (await planning.getPlan(ALICE))!;
    expect(view.plan).toMatchObject({ startDate: "2026-11-30", endDate: "2027-07-25", dailyCapacityMin: 120 });
    expect(view.phases.map((p) => p.number)).toEqual([1, 2, 3, 4]);
    expect(view.weeks).toHaveLength(34);
    expect(view.weeks[0]).toMatchObject({ weekNo: 1, phaseNumber: 1, startDate: "2026-11-30", doneTasks: 1 });
    expect(view.weeks[0]!.totalTasks).toBeGreaterThan(0);
    expect(view.checkpoints.map((c) => c.date)).toEqual(["2027-01-03", "2027-03-28", "2027-05-30", "2027-07-25"]);
    expect(view.progress.doneTasks).toBe(1);
    expect(view.progress.totalTasks).toBe(view.weeks.reduce((sum, w) => sum + w.totalTasks, 0));
  });

  it("returns null before seeding", async () => {
    expect(await planning.getPlan(ALICE)).toBeNull();
  });
});

describe("planning service: rescheduleOverdue", () => {
  it.each([
    ["one missed day", "2026-12-01", ["2026-11-30"]],
    ["three missed days", "2026-12-03", ["2026-11-30", "2026-12-01", "2026-12-02"]],
  ])("%s moves forward without any day exceeding capacity", async (_label, today, missed) => {
    await planning.seedRoadmap(ALICE);
    const result = await planning.rescheduleOverdue(ALICE, today);
    expect(result.moved).toBeGreaterThan(0);
    const days = await minutesByDay(ALICE);
    for (const day of missed) expect(days[day]).toBeUndefined();
    expect(Object.values(days).every((m) => m <= 120)).toBe(true);
    const moved = await db.select().from(tasks).where(and(eq(tasks.userId, ALICE), eq(tasks.originalDate, missed[0]!)));
    expect(moved.map((t) => t.plannedDate).every((d) => d === today)).toBe(true);
    expect((await planning.rescheduleOverdue(ALICE, today)).moved).toBe(0);
  });

  it("skips the caller's rest days", async () => {
    await planning.seedRoadmap(ALICE);
    await db.insert(restDays).values({ userId: ALICE, date: "2026-12-01" });
    await planning.rescheduleOverdue(ALICE, "2026-12-01");
    const days = await minutesByDay(ALICE);
    expect(days["2026-12-01"]).toBeUndefined();
    expect(days["2026-12-02"]).toBe(120);
  });

  it("ignores another user's rest days and tasks", async () => {
    await planning.seedRoadmap(ALICE);
    await planning.seedRoadmap(BOB);
    await db.insert(restDays).values({ userId: BOB, date: "2026-12-01" });
    await planning.rescheduleOverdue(ALICE, "2026-12-01");
    expect((await minutesByDay(ALICE))["2026-12-01"]).toBe(120);
    expect((await minutesByDay(BOB))["2026-11-30"]).toBe(120);
  });

  it("works for a user without a plan using the default capacity", async () => {
    expect(await planning.rescheduleOverdue(ALICE, "2026-12-01")).toEqual({ moved: 0 });
  });
});
