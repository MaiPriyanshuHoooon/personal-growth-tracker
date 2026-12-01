import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { Task, TodayResponse, type TaskCreate } from "@pgt/contracts";
import { createTestDb } from "../../db/test-db";
import { users } from "../../db/schema";
import { createTracksService } from "../tracks/index";
import { createTasksService } from "./index";

const ALICE = "user-alice";
const BOB = "user-bob";
const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const DAY = "2026-11-30";

type Db = Awaited<ReturnType<typeof createTestDb>>;
let db: Db;
let clock: Date;
let tasks: ReturnType<typeof createTasksService>;
let tracks: ReturnType<typeof createTracksService>;
let aliceTrackId: string;
let bobTrackId: string;

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(users).values([
    { id: ALICE, name: "Alice", email: "alice@example.com" },
    { id: BOB, name: "Bob", email: "bob@example.com" },
  ]);
  clock = new Date("2026-11-30T04:00:00.000Z");
  tracks = createTracksService(db);
  tasks = createTasksService(db, { now: () => clock });
  aliceTrackId = (await tracks.createTrack(ALICE, { name: "DSA", template: "course", color: "azure" })).id;
  bobTrackId = (await tracks.createTrack(BOB, { name: "Bob's", template: "blank", color: "ember" })).id;
});

const input = (overrides: Partial<TaskCreate> = {}): TaskCreate => ({
  trackId: aliceTrackId,
  plannedDate: DAY,
  minutes: 30,
  title: "Active recall",
  ...overrides,
});

const createOwn = async (overrides: Partial<TaskCreate> = {}) => {
  const task = await tasks.createTask(ALICE, input(overrides));
  if (!task) throw new Error("createTask returned null for own track");
  return task;
};

describe("tasks service: happy path", () => {
  it("createTask returns a valid open Task on the caller's track", async () => {
    const task = await createOwn({ startLocal: "07:30" });
    expect(() => Task.parse(task)).not.toThrow();
    expect(task).toMatchObject({
      trackId: aliceTrackId,
      plannedDate: DAY,
      startLocal: "07:30",
      minutes: 30,
      title: "Active recall",
      status: "open",
      completedAt: null,
      originalDate: null,
    });
  });

  it("createTask defaults startLocal to null", async () => {
    expect((await createOwn()).startLocal).toBeNull();
  });

  it("getToday returns a valid TodayResponse for the requested date only", async () => {
    const today = await createOwn();
    await createOwn({ plannedDate: "2026-12-01", title: "Tomorrow" });
    await createOwn({ plannedDate: "2026-11-29", title: "Yesterday" });
    const response = await tasks.getToday(ALICE, DAY);
    expect(() => TodayResponse.parse(response)).not.toThrow();
    expect(response.date).toBe(DAY);
    expect(response.tasks.map((t) => t.id)).toEqual([today.id]);
  });

  it("deleteTask removes the task, then reports false", async () => {
    const task = await createOwn();
    expect(await tasks.deleteTask(ALICE, task.id)).toBe(true);
    expect((await tasks.getToday(ALICE, DAY)).tasks).toEqual([]);
    expect(await tasks.deleteTask(ALICE, task.id)).toBe(false);
  });

  it("deleting a track that has tasks keeps the track and its tasks", async () => {
    const task = await createOwn();
    await tracks.deleteTrack(ALICE, aliceTrackId).catch(() => undefined);
    expect((await tasks.getToday(ALICE, DAY)).tasks.map((t) => t.id)).toEqual([task.id]);
    expect(await tracks.getTrack(ALICE, aliceTrackId)).toMatchObject({ id: aliceTrackId });
  });

  it("deleting a user still removes their tracks and tasks", async () => {
    await createOwn();
    await db.delete(users).where(eq(users.id, ALICE));
    expect((await tasks.getToday(ALICE, DAY)).tasks).toEqual([]);
    expect(await tracks.listTracks(ALICE)).toEqual([]);
    expect(await tracks.listTracks(BOB)).toHaveLength(1);
  });
});

describe("tasks service: ordering", () => {
  it.each([
    [
      "start time ascending, untimed last in creation order",
      [
        { title: "A" },
        { title: "B", startLocal: "09:00" },
        { title: "C" },
        { title: "D", startLocal: "07:30" },
      ],
      ["D", "B", "A", "C"],
    ],
    [
      "same start time falls back to position",
      [
        { title: "First", startLocal: "09:00" },
        { title: "Second", startLocal: "09:00" },
        { title: "Early", startLocal: "06:00" },
      ],
      ["Early", "First", "Second"],
    ],
    ["untimed only keeps creation order", [{ title: "X" }, { title: "Y" }, { title: "Z" }], ["X", "Y", "Z"]],
    [
      "lexical times sort chronologically",
      [
        { title: "Late", startLocal: "21:00" },
        { title: "Morning", startLocal: "08:05" },
        { title: "Noon", startLocal: "12:00" },
      ],
      ["Morning", "Noon", "Late"],
    ],
  ] as const)("%s", async (_label, specs, expected) => {
    for (const spec of specs) await createOwn(spec);
    expect((await tasks.getToday(ALICE, DAY)).tasks.map((t) => t.title)).toEqual(expected);
  });

  it("positions increase per day in creation order", async () => {
    const a = await createOwn({ title: "A" });
    const b = await createOwn({ title: "B" });
    expect(b.position).toBeGreaterThan(a.position);
  });
});

describe("tasks service: totals", () => {
  it.each([
    ["empty day", [], [], { plannedMinutes: 0, doneMinutes: 0, doneCount: 0, totalCount: 0 }],
    ["nothing done", [30, 45, 25], [], { plannedMinutes: 100, doneMinutes: 0, doneCount: 0, totalCount: 3 }],
    ["one done", [30, 45, 25], [1], { plannedMinutes: 100, doneMinutes: 45, doneCount: 1, totalCount: 3 }],
    ["all done", [30, 45, 25], [0, 1, 2], { plannedMinutes: 100, doneMinutes: 100, doneCount: 3, totalCount: 3 }],
    ["single max task done", [600], [0], { plannedMinutes: 600, doneMinutes: 600, doneCount: 1, totalCount: 1 }],
  ] as const)("%s", async (_label, minutes, doneIndexes, expected) => {
    const created = [];
    for (const m of minutes) created.push(await createOwn({ minutes: m }));
    for (const i of doneIndexes) await tasks.completeTask(ALICE, created[i]!.id);
    expect((await tasks.getToday(ALICE, DAY)).totals).toEqual(expected);
  });

  it("totals exclude other days and other users", async () => {
    await createOwn({ minutes: 20 });
    await createOwn({ minutes: 50, plannedDate: "2026-12-01" });
    await tasks.createTask(BOB, { trackId: bobTrackId, plannedDate: DAY, minutes: 90, title: "Bob's" });
    expect((await tasks.getToday(ALICE, DAY)).totals).toEqual({ plannedMinutes: 20, doneMinutes: 0, doneCount: 0, totalCount: 1 });
  });

  it("uncomplete removes the task from done totals", async () => {
    const task = await createOwn({ minutes: 40 });
    await tasks.completeTask(ALICE, task.id);
    await tasks.uncompleteTask(ALICE, task.id);
    expect((await tasks.getToday(ALICE, DAY)).totals).toEqual({ plannedMinutes: 40, doneMinutes: 0, doneCount: 0, totalCount: 1 });
  });
});

describe("tasks service: default date is today in Asia/Kolkata", () => {
  it.each([
    ["UTC morning", "2026-11-30T04:00:00.000Z", "2026-11-30"],
    ["one second before IST midnight", "2026-11-30T18:29:59.000Z", "2026-11-30"],
    ["IST midnight", "2026-11-30T18:30:00.000Z", "2026-12-01"],
    ["late UTC evening is next IST day", "2026-11-30T23:00:00.000Z", "2026-12-01"],
    ["IST new year", "2026-12-31T18:30:00.000Z", "2027-01-01"],
  ])("%s (%s) -> %s", async (_label, now, expected) => {
    clock = new Date(now);
    await createOwn({ plannedDate: expected, title: "Due" });
    const response = await tasks.getToday(ALICE);
    expect(response.date).toBe(expected);
    expect(response.tasks.map((t) => t.title)).toEqual(["Due"]);
  });
});

describe("tasks service: complete and uncomplete", () => {
  it("completeTask marks done with completedAt from the clock", async () => {
    const task = await createOwn();
    const done = await tasks.completeTask(ALICE, task.id);
    expect(done).toMatchObject({ id: task.id, status: "done", completedAt: clock });
  });

  it("completeTask is idempotent and keeps the first completedAt", async () => {
    const task = await createOwn();
    const first = await tasks.completeTask(ALICE, task.id);
    clock = new Date("2026-11-30T05:00:00.000Z");
    const second = await tasks.completeTask(ALICE, task.id);
    expect(second).toMatchObject({ status: "done", completedAt: first!.completedAt });
    expect((await tasks.getToday(ALICE, DAY)).totals.doneCount).toBe(1);
  });

  it.each([
    ["an open task", false],
    ["a done task", true],
  ])("uncompleteTask on %s returns it open with completedAt cleared", async (_label, completeFirst) => {
    const task = await createOwn();
    if (completeFirst) await tasks.completeTask(ALICE, task.id);
    const open = await tasks.uncompleteTask(ALICE, task.id);
    expect(open).toMatchObject({ id: task.id, status: "open", completedAt: null });
    expect(await tasks.uncompleteTask(ALICE, task.id)).toMatchObject({ status: "open", completedAt: null });
  });

  it("getToday reflects completion state", async () => {
    const task = await createOwn();
    await tasks.completeTask(ALICE, task.id);
    expect((await tasks.getToday(ALICE, DAY)).tasks[0]).toMatchObject({ status: "done", completedAt: clock });
  });
});

describe("tasks service: edge cases", () => {
  it.each([
    ["a missing id", MISSING_ID],
    ["a malformed id", "not-a-uuid"],
  ])("complete/uncomplete/delete with %s return null/null/false", async (_label, id) => {
    expect(await tasks.completeTask(ALICE, id)).toBeNull();
    expect(await tasks.uncompleteTask(ALICE, id)).toBeNull();
    expect(await tasks.deleteTask(ALICE, id)).toBe(false);
  });

  it("createTask on a missing track returns null", async () => {
    expect(await tasks.createTask(ALICE, input({ trackId: MISSING_ID }))).toBeNull();
    expect((await tasks.getToday(ALICE, DAY)).tasks).toEqual([]);
  });

  it.each([
    ["minutes 0", { minutes: 0 }],
    ["minutes 601", { minutes: 601 }],
    ["empty title", { title: "" }],
    ["title too long", { title: "a".repeat(121) }],
    ["bad startLocal", { startLocal: "25:00" }],
    ["bad plannedDate", { plannedDate: "2026-02-30" }],
    ["bad trackId", { trackId: "nope" }],
  ])("createTask rejects %s", async (_label, overrides) => {
    await expect(tasks.createTask(ALICE, input(overrides as Partial<TaskCreate>))).rejects.toThrow();
    expect((await tasks.getToday(ALICE, DAY)).tasks).toEqual([]);
  });

  it.each([["tomorrow"], ["2026-13-01"], ["2026-02-30"], ["30-11-2026"]])("getToday rejects date %s", async (date) => {
    await expect(tasks.getToday(ALICE, date)).rejects.toThrow();
  });
});

describe("tasks service: cross-user isolation", () => {
  it.each([
    ["completeTask", (id: string) => tasks.completeTask(BOB, id), null],
    ["uncompleteTask", (id: string) => tasks.uncompleteTask(BOB, id), null],
    ["deleteTask", (id: string) => tasks.deleteTask(BOB, id), false],
  ] as const)("user B %s on user A's task returns %j and leaves it intact", async (_op, act, expected) => {
    const aliceTask = await createOwn();
    expect(await act(aliceTask.id)).toEqual(expected);
    expect((await tasks.getToday(ALICE, DAY)).tasks).toEqual([aliceTask]);
  });

  it("user B's today never includes user A's tasks", async () => {
    await createOwn();
    expect(await tasks.getToday(BOB, DAY)).toEqual({
      date: DAY,
      tasks: [],
      totals: { plannedMinutes: 0, doneMinutes: 0, doneCount: 0, totalCount: 0 },
    });
  });

  it("user B cannot create a task on user A's track", async () => {
    expect(await tasks.createTask(BOB, input({ trackId: aliceTrackId }))).toBeNull();
    expect((await tasks.getToday(BOB, DAY)).tasks).toEqual([]);
    expect((await tasks.getToday(ALICE, DAY)).tasks).toEqual([]);
  });

  it("user B cannot uncomplete user A's done task", async () => {
    const aliceTask = await createOwn();
    const done = await tasks.completeTask(ALICE, aliceTask.id);
    expect(await tasks.uncompleteTask(BOB, aliceTask.id)).toBeNull();
    expect((await tasks.getToday(ALICE, DAY)).tasks).toEqual([done]);
  });
});
