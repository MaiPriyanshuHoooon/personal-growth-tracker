import { beforeEach, describe, expect, it } from "vitest";
import { and, eq, isNotNull } from "drizzle-orm";
import { createTestDb } from "../../db/test-db";
import type { PlanResponse } from "@pgt/contracts";
import { phases, planWeeks, plans, restDays, tasks, users } from "../../db/schema";
import { createTracksService } from "../tracks/index";
import { addDays, createPlanningService, PhaseLimitError } from "./index";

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

type Editor = {
  seedRoadmap(userId: string, body?: unknown): Promise<{ created: boolean }>;
  updatePlan(userId: string, body: unknown): Promise<PlanResponse | null>;
  updatePhase(userId: string, phaseNumber: number, body: unknown): Promise<PlanResponse | null>;
  addPhase(userId: string, body: unknown): Promise<PlanResponse | null>;
  deletePhase(userId: string, phaseNumber: number): Promise<PlanResponse | null>;
  addWeek(userId: string, body: unknown): Promise<PlanResponse | null>;
  updateWeek(userId: string, weekNo: number, body: unknown): Promise<PlanResponse | null>;
  deleteWeek(userId: string, weekNo: number): Promise<PlanResponse | null>;
  deletePlan(userId: string): Promise<boolean>;
};
const editor = () => planning as unknown as Editor;

const tasksOf = (userId: string) => db.select().from(tasks).where(eq(tasks.userId, userId));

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

describe("planning service: seedRoadmap with a body", () => {
  it.each([
    ["no body", undefined],
    ["the default template", { template: "default" }],
  ])("%s seeds the starter roadmap from 2026-11-30", async (_label, body) => {
    expect((await editor().seedRoadmap(ALICE, body)).created).toBe(true);
    const view = (await planning.getPlan(ALICE))!;
    expect(view.plan).toMatchObject({ startDate: "2026-11-30", endDate: "2027-07-25", dailyCapacityMin: 120 });
    expect(view.weeks).toHaveLength(34);
    expect((await minutesByDay(ALICE))["2026-11-30"]).toBe(120);
  });

  it("the default template with a start date moves the whole roadmap", async () => {
    await editor().seedRoadmap(ALICE, { template: "default", startDate: "2026-12-07" });
    const view = (await planning.getPlan(ALICE))!;
    expect(view.plan).toMatchObject({ startDate: "2026-12-07", endDate: "2027-08-01" });
    expect(view.weeks[0]).toMatchObject({ weekNo: 1, startDate: "2026-12-07" });
    const days = await minutesByDay(ALICE);
    expect(days["2026-11-30"]).toBeUndefined();
    expect(days["2026-12-07"]).toBe(120);
  });

  it.each([
    [1, "2026-12-07", "2026-12-13"],
    [4, "2026-12-07", "2027-01-03"],
    [104, "2026-12-07", "2028-12-03"],
  ])("a blank plan of %i weeks from %s has one phase, empty weeks and no tasks", async (weeks, startDate, endDate) => {
    expect((await editor().seedRoadmap(ALICE, { template: "blank", weeks, startDate })).created).toBe(true);
    const view = (await planning.getPlan(ALICE))!;
    expect(view.plan).toMatchObject({ startDate, endDate });
    expect(view.phases).toHaveLength(1);
    expect(view.phases[0]).toMatchObject({ number: 1, startDate, endDate });
    expect(view.weeks.map((w) => w.weekNo)).toEqual(Array.from({ length: weeks }, (_, i) => i + 1));
    expect(view.weeks.every((w) => w.phaseNumber === 1 && w.totalTasks === 0)).toBe(true);
    expect(view.weeks[0]!.startDate).toBe(startDate);
    expect(view.progress).toEqual({ totalTasks: 0, doneTasks: 0 });
    expect(await tasksOf(ALICE)).toEqual([]);
  });

  it.each([
    ["an unknown template", { template: "custom" }],
    ["0 blank weeks", { template: "blank", weeks: 0 }],
    ["105 blank weeks", { template: "blank", weeks: 105 }],
    ["a bad start date", { template: "default", startDate: "2026-02-30" }],
  ])("rejects %s and creates nothing", async (_label, body) => {
    await expect(editor().seedRoadmap(ALICE, body)).rejects.toThrow();
    expect(await planning.getPlan(ALICE)).toBeNull();
  });
});

const seedBlank = (userId: string, weeks: number, startDate = "2026-12-07") =>
  editor().seedRoadmap(userId, { template: "blank", weeks, startDate });

const datesOf = async (userId: string) => {
  const view = (await planning.getPlan(userId))!;
  return {
    plan: [view.plan.startDate, view.plan.endDate],
    phases: view.phases.map((p) => [p.startDate, p.endDate]),
    weeks: view.weeks.map((w) => w.startDate),
  };
};

describe("planning service: updatePlan", () => {
  it("renames the plan and changes daily capacity", async () => {
    await seedBlank(ALICE, 2);
    const view = (await editor().updatePlan(ALICE, { name: "My roadmap", dailyCapacityMin: 90 }))!;
    expect(view.plan).toMatchObject({ name: "My roadmap", dailyCapacityMin: 90, startDate: "2026-12-07" });
  });

  it.each([
    ["forward 7 days", "2026-12-07", 7],
    ["back 2 days", "2026-11-28", -2],
    ["forward 33 days", "2027-01-02", 33],
  ])("a start date %s shifts phases, weeks and planned tasks by the delta", async (_label, startDate, delta) => {
    await planning.seedRoadmap(ALICE);
    await planning.seedRoadmap(BOB);
    const shift = (d: string) => addDays(d, delta);
    const before = await datesOf(ALICE);
    const beforeTasks = new Map((await tasksOf(ALICE)).map((t) => [t.id, t.plannedDate]));
    const bobBefore = await tasksOf(BOB);
    const view = (await editor().updatePlan(ALICE, { startDate }))!;
    expect(view.plan.startDate).toBe(startDate);
    expect(await datesOf(ALICE)).toEqual({
      plan: before.plan.map(shift),
      phases: before.phases.map((p) => p.map(shift)),
      weeks: before.weeks.map(shift),
    });
    const after = await tasksOf(ALICE);
    expect(after).toHaveLength(beforeTasks.size);
    expect(after.every((t) => t.plannedDate === shift(beforeTasks.get(t.id)!))).toBe(true);
    expect(await tasksOf(BOB)).toEqual(bobBefore);
  });

  it("leaves tasks outside the plan where they are", async () => {
    await planning.seedRoadmap(ALICE);
    const [planned] = await tasksOf(ALICE);
    const [manual] = await db
      .insert(tasks)
      .values({ userId: ALICE, trackId: planned!.trackId, plannedDate: "2026-12-01", minutes: 30, title: "Manual", position: 9 })
      .returning();
    await editor().updatePlan(ALICE, { startDate: "2026-12-07" });
    const [after] = await db.select().from(tasks).where(eq(tasks.id, manual!.id));
    expect(after!.plannedDate).toBe("2026-12-01");
  });

  it.each([
    ["an empty name", { name: "" }],
    ["a bad start date", { startDate: "2026-02-30" }],
    ["capacity 601", { dailyCapacityMin: 601 }],
  ])("rejects %s and changes nothing", async (_label, body) => {
    await seedBlank(ALICE, 2);
    const before = await planning.getPlan(ALICE);
    await expect(editor().updatePlan(ALICE, body)).rejects.toThrow();
    expect(await planning.getPlan(ALICE)).toEqual(before);
  });

  it("returns null without a plan, even when another user has one", async () => {
    await seedBlank(BOB, 2);
    expect(await editor().updatePlan(ALICE, { name: "Mine" })).toBeNull();
    expect((await planning.getPlan(BOB))!.plan.name).not.toBe("Mine");
  });
});

describe("planning service: updatePhase", () => {
  it("updates name, targets and checkpoint of the caller's phase", async () => {
    await seedBlank(ALICE, 2);
    const view = (await editor().updatePhase(ALICE, 1, { name: "Basics", targets: "Arrays", checkpoint: "Mock test" }))!;
    expect(view.phases[0]).toMatchObject({ number: 1, name: "Basics", targets: "Arrays", checkpoint: "Mock test" });
    expect(view.checkpoints[0]!.title).toBe("Mock test");
  });

  it.each([
    ["a phase number that does not exist", ALICE, 2],
    ["a caller without a plan whose number exists for another user", BOB, 1],
  ])("returns null for %s", async (_label, userId, phaseNumber) => {
    await seedBlank(ALICE, 2);
    expect(await editor().updatePhase(userId, phaseNumber, { name: "X" })).toBeNull();
    expect((await planning.getPlan(ALICE))!.phases[0]!.name).not.toBe("X");
  });
});

describe("planning service: phases", () => {
  it("addPhase appends the next phase number with optional targets and checkpoint", async () => {
    await seedBlank(ALICE, 2);
    const view = (await editor().addPhase(ALICE, { name: "Polish", targets: "Mocks" }))!;
    expect(view.phases.map((p) => [p.number, p.name, p.targets, p.checkpoint])).toEqual([
      [1, "Phase 1", "", ""],
      [2, "Polish", "Mocks", ""],
    ]);
  });

  it("deletePhase removes an empty phase and renumbers later ones", async () => {
    await seedBlank(ALICE, 2);
    await editor().addPhase(ALICE, { name: "B" });
    await editor().addPhase(ALICE, { name: "C" });
    const view = (await editor().deletePhase(ALICE, 2))!;
    expect(view.phases.map((p) => [p.number, p.name])).toEqual([
      [1, "Phase 1"],
      [2, "C"],
    ]);
  });

  it("deletePhase deletes its weeks and their tasks, then shifts later weeks and phases up", async () => {
    await seedBlank(ALICE, 2);
    await editor().addPhase(ALICE, { name: "B" });
    await editor().addWeek(ALICE, { topics: "Graphs", phaseNumber: 2 });
    const before = (await planning.getPlan(ALICE))!;
    const doomed = before.weeks.filter((w) => w.phaseNumber === 1).length;
    const view = (await editor().deletePhase(ALICE, 1))!;
    expect(doomed).toBe(2);
    expect(view.phases.map((p) => [p.number, p.name])).toEqual([[1, "B"]]);
    expect(view.weeks.map((w) => [w.weekNo, w.phaseNumber, w.topics, w.startDate])).toEqual([[1, 1, "Graphs", "2026-12-07"]]);
    expect((await tasksOf(ALICE)).filter((t) => t.planWeekId !== null)).toHaveLength(0);
  });

  it("re-dates empty phases to the day after the plan end when weeks change", async () => {
    await seedBlank(ALICE, 2);
    await editor().addPhase(ALICE, { name: "B" });
    const view = (await editor().deleteWeek(ALICE, 2))!;
    expect(view.plan.endDate).toBe("2026-12-13");
    expect(view.phases[1]).toMatchObject({ startDate: "2026-12-14", endDate: "2026-12-14" });
  });

  it("phases and weeks carry ids", async () => {
    await seedBlank(ALICE, 1);
    const view = (await planning.getPlan(ALICE))!;
    expect(view.phases[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(view.weeks[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each([
    ["deletePhase on a missing phase", () => editor().deletePhase(ALICE, 9)],
    ["deletePhase on another user's phase", () => editor().deletePhase(BOB, 1)],
    ["addPhase without a plan", () => editor().addPhase(BOB, { name: "X" })],
  ])("%s returns null and changes nothing", async (_label, act) => {
    await seedBlank(ALICE, 2);
    const before = await planning.getPlan(ALICE);
    expect(await act()).toBeNull();
    expect(await planning.getPlan(ALICE)).toEqual(before);
  });

  it("addPhase stops at 52 phases", async () => {
    await seedBlank(ALICE, 1);
    for (let n = 2; n <= 52; n += 1) await editor().addPhase(ALICE, { name: `P${n}` });
    await expect(editor().addPhase(ALICE, { name: "One too many" })).rejects.toBeInstanceOf(PhaseLimitError);
    expect((await planning.getPlan(ALICE))!.phases).toHaveLength(52);
  });

  it.each([
    ["empty name", { name: "" }],
    ["501-char targets", { name: "X", targets: "a".repeat(501) }],
  ])("addPhase with %s throws", async (_label, body) => {
    await seedBlank(ALICE, 2);
    await expect(editor().addPhase(ALICE, body)).rejects.toThrow();
  });
});

describe("planning service: weeks", () => {
  it("addWeek appends after the last week in the last week's phase", async () => {
    await seedBlank(ALICE, 2);
    const view = (await editor().addWeek(ALICE, { topics: "Graphs" }))!;
    expect(view.weeks).toHaveLength(3);
    expect(view.weeks[2]).toMatchObject({ weekNo: 3, phaseNumber: 1, startDate: "2026-12-21", topics: "Graphs", totalTasks: 0 });
  });

  it("addWeek puts the week in the given phase", async () => {
    await planning.seedRoadmap(ALICE);
    const view = (await editor().addWeek(ALICE, { topics: "Extra", phaseNumber: 2 }))!;
    expect(view.weeks.at(-1)).toMatchObject({ weekNo: 35, phaseNumber: 2, startDate: "2027-07-26", topics: "Extra" });
  });

  it("updateWeek changes topics of the caller's week only", async () => {
    await seedBlank(ALICE, 2);
    await seedBlank(BOB, 2);
    const view = (await editor().updateWeek(ALICE, 2, { topics: "Trees" }))!;
    expect(view.weeks[1]!.topics).toBe("Trees");
    expect((await planning.getPlan(BOB))!.weeks[1]!.topics).not.toBe("Trees");
  });

  it("deleteWeek removes its tasks, renumbers later weeks and shifts them back 7 days", async () => {
    await planning.seedRoadmap(ALICE);
    const weeksBefore = await db.select().from(planWeeks).where(eq(planWeeks.userId, ALICE));
    const weekId = (no: number) => weeksBefore.find((w) => w.weekNo === no)!.id;
    const allBefore = await tasksOf(ALICE);
    const inWeek = (no: number) => allBefore.filter((t) => t.planWeekId === weekId(no));
    const deletedIds = inWeek(2).map((t) => t.id);
    const week1 = new Map(inWeek(1).map((t) => [t.id, t.plannedDate]));
    const week3 = new Map(inWeek(3).map((t) => [t.id, t.plannedDate]));
    const before = (await planning.getPlan(ALICE))!;
    const view = (await editor().deleteWeek(ALICE, 2))!;
    expect(view.weeks.map((w) => w.weekNo)).toEqual(Array.from({ length: 33 }, (_, i) => i + 1));
    expect(view.weeks[0]).toMatchObject({ startDate: "2026-11-30", topics: before.weeks[0]!.topics });
    expect(view.weeks[1]).toMatchObject({ startDate: "2026-12-07", topics: before.weeks[2]!.topics });
    expect(view.weeks.at(-1)).toMatchObject({ startDate: "2027-07-12", topics: before.weeks[33]!.topics });
    const after = await tasksOf(ALICE);
    expect(after.filter((t) => deletedIds.includes(t.id))).toEqual([]);
    expect(after).toHaveLength(allBefore.length - deletedIds.length);
    for (const t of after) {
      if (week1.has(t.id)) expect(t.plannedDate).toBe(week1.get(t.id));
      if (week3.has(t.id)) expect(t.plannedDate).toBe(addDays(week3.get(t.id)!, -7));
    }
    expect(view.progress.totalTasks).toBe(after.length);
  });

  it("deleteWeek on the last week leaves earlier weeks unchanged", async () => {
    await seedBlank(ALICE, 3);
    const view = (await editor().deleteWeek(ALICE, 3))!;
    expect(view.weeks.map((w) => [w.weekNo, w.startDate])).toEqual([
      [1, "2026-12-07"],
      [2, "2026-12-14"],
    ]);
  });

  it.each([
    ["updateWeek on a missing week", () => editor().updateWeek(ALICE, 3, { topics: "X" })],
    ["deleteWeek on a missing week", () => editor().deleteWeek(ALICE, 3)],
    ["updateWeek on another user's week", () => editor().updateWeek(BOB, 1, { topics: "X" })],
    ["deleteWeek on another user's week", () => editor().deleteWeek(BOB, 1)],
    ["addWeek without a plan", () => editor().addWeek(BOB, { topics: "X" })],
  ])("%s returns null and changes nothing", async (_label, act) => {
    await seedBlank(ALICE, 2);
    const before = await planning.getPlan(ALICE);
    expect(await act()).toBeNull();
    expect(await planning.getPlan(ALICE)).toEqual(before);
    expect(await planning.getPlan(BOB)).toBeNull();
  });

  it.each([
    ["addWeek with empty topics", () => editor().addWeek(ALICE, { topics: "" })],
    ["addWeek with 501-char topics", () => editor().addWeek(ALICE, { topics: "a".repeat(501) })],
    ["updateWeek with empty topics", () => editor().updateWeek(ALICE, 1, { topics: "" })],
  ])("%s throws and changes nothing", async (_label, act) => {
    await seedBlank(ALICE, 2);
    const before = await planning.getPlan(ALICE);
    await expect(act()).rejects.toThrow();
    expect(await planning.getPlan(ALICE)).toEqual(before);
  });
});

describe("planning service: deletePlan", () => {
  it("deletes the plan, phases, weeks and planned tasks but keeps manual tasks and tracks", async () => {
    await planning.seedRoadmap(ALICE);
    await planning.seedRoadmap(BOB);
    const [planned] = await tasksOf(ALICE);
    await db.insert(tasks).values({ userId: ALICE, trackId: planned!.trackId, plannedDate: "2026-12-01", minutes: 30, title: "Manual", position: 9 });
    const bobTasks = (await tasksOf(BOB)).length;
    expect(await editor().deletePlan(ALICE)).toBe(true);
    expect(await planning.getPlan(ALICE)).toBeNull();
    expect(await db.select().from(phases).where(eq(phases.userId, ALICE))).toEqual([]);
    expect(await db.select().from(planWeeks).where(eq(planWeeks.userId, ALICE))).toEqual([]);
    expect((await tasksOf(ALICE)).map((t) => t.title)).toEqual(["Manual"]);
    expect(await createTracksService(db).listTracks(ALICE)).toHaveLength(7);
    expect(await tasksOf(BOB)).toHaveLength(bobTasks);
    expect(await planning.getPlan(BOB)).not.toBeNull();
  });

  it("returns false without a plan and leaves another user's plan alone", async () => {
    await planning.seedRoadmap(BOB);
    expect(await editor().deletePlan(ALICE)).toBe(false);
    expect(await planning.getPlan(BOB)).not.toBeNull();
  });

  it.each([
    ["the starter roadmap", { template: "default" }, 34],
    ["a blank plan", { template: "blank", weeks: 6, startDate: "2026-12-07" }, 6],
  ])("then seeding %s again works and reuses tracks", async (_label, body, weeks) => {
    await planning.seedRoadmap(ALICE);
    await editor().deletePlan(ALICE);
    expect((await editor().seedRoadmap(ALICE, body)).created).toBe(true);
    expect((await planning.getPlan(ALICE))!.weeks).toHaveLength(weeks);
    expect(await createTracksService(db).listTracks(ALICE)).toHaveLength(7);
    expect(await db.select().from(plans).where(eq(plans.userId, ALICE))).toHaveLength(1);
  });
});

