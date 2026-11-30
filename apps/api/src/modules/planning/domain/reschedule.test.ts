import { describe, expect, it } from "vitest";
import { reschedule, type ScheduledTask } from "./reschedule.js";

const task = (id: string, plannedDate: string, minutes: number, extra: Partial<ScheduledTask> = {}): ScheduledTask => ({
  id,
  plannedDate,
  minutes,
  position: 0,
  status: "open",
  originalDate: null,
  ...extra,
});

const layout = (tasks: ScheduledTask[]) =>
  Object.fromEntries([...tasks].sort((a, b) => a.id.localeCompare(b.id)).map((t) => [t.id, t.plannedDate]));

const usedByDay = (tasks: ScheduledTask[]) =>
  tasks
    .filter((t) => t.status !== "skipped")
    .reduce<Record<string, number>>((acc, t) => ({ ...acc, [t.plannedDate]: (acc[t.plannedDate] ?? 0) + t.minutes }), {});

const options = { today: "2026-12-02", capacityMinutes: 120, restDays: [] as string[] };

describe("reschedule", () => {
  it.each([
    {
      name: "single missed day moves to today",
      tasks: [task("a", "2026-12-01", 60), task("b", "2026-12-01", 60)],
      opts: options,
      expected: { a: "2026-12-02", b: "2026-12-02" },
    },
    {
      name: "multiple missed days keep order and fill forward",
      tasks: [task("a", "2026-11-30", 120), task("b", "2026-12-01", 120)],
      opts: options,
      expected: { a: "2026-12-02", b: "2026-12-03" },
    },
    {
      name: "rest day is skipped",
      tasks: [task("a", "2026-11-30", 120), task("b", "2026-12-01", 120)],
      opts: { ...options, restDays: ["2026-12-03"] },
      expected: { a: "2026-12-02", b: "2026-12-04" },
    },
    {
      name: "today as a rest day is skipped",
      tasks: [task("a", "2026-12-01", 30)],
      opts: { ...options, restDays: ["2026-12-02"] },
      expected: { a: "2026-12-03" },
    },
    {
      name: "task larger than capacity sits alone on an empty day",
      tasks: [task("big", "2026-12-01", 200), task("c", "2026-12-03", 30)],
      opts: options,
      expected: { big: "2026-12-02", c: "2026-12-03" },
    },
    {
      name: "task larger than capacity waits for an empty day",
      tasks: [task("a", "2026-12-01", 10), task("big", "2026-12-01", 200, { position: 1 })],
      opts: options,
      expected: { a: "2026-12-02", big: "2026-12-03" },
    },
    {
      name: "full future days cascade forward keeping order",
      tasks: [
        task("missed", "2026-12-01", 60),
        task("d2a", "2026-12-02", 60),
        task("d2b", "2026-12-02", 60, { position: 1 }),
        task("d3a", "2026-12-03", 120),
        task("d4a", "2026-12-04", 30),
      ],
      opts: options,
      expected: { missed: "2026-12-02", d2a: "2026-12-02", d2b: "2026-12-03", d3a: "2026-12-04", d4a: "2026-12-05" },
    },
    {
      name: "future tasks with room never move earlier",
      tasks: [task("missed", "2026-12-01", 30), task("later", "2026-12-09", 30)],
      opts: options,
      expected: { missed: "2026-12-02", later: "2026-12-09" },
    },
    {
      name: "done tasks never move but use capacity",
      tasks: [
        task("pastDone", "2026-11-30", 60, { status: "done" }),
        task("todayDone", "2026-12-02", 100, { status: "done" }),
        task("missed", "2026-12-01", 30),
      ],
      opts: options,
      expected: { pastDone: "2026-11-30", todayDone: "2026-12-02", missed: "2026-12-03" },
    },
    {
      name: "skipped tasks never move and free their capacity",
      tasks: [task("skip", "2026-11-30", 60, { status: "skipped" }), task("todaySkip", "2026-12-02", 120, { status: "skipped" }), task("missed", "2026-12-01", 120)],
      opts: options,
      expected: { skip: "2026-11-30", todaySkip: "2026-12-02", missed: "2026-12-02" },
    },
    {
      name: "nothing overdue changes nothing",
      tasks: [task("a", "2026-12-02", 60), task("b", "2026-12-03", 60)],
      opts: options,
      expected: { a: "2026-12-02", b: "2026-12-03" },
    },
  ])("$name", ({ tasks, opts, expected }) => {
    const result = reschedule(tasks, opts);
    expect(layout(result)).toEqual(expected);
    const isOversize = (t: ScheduledTask) => t.minutes > opts.capacityMinutes;
    for (const [day, used] of Object.entries(usedByDay(result.filter((t) => t.plannedDate >= opts.today && !isOversize(t))))) {
      expect(used, day).toBeLessThanOrEqual(opts.capacityMinutes);
    }
    expect(result.some((t) => opts.restDays.includes(t.plannedDate) && t.status === "open")).toBe(false);
  });

  it("sets originalDate on first move only and keeps it on later moves", () => {
    const first = reschedule([task("a", "2026-12-01", 120), task("b", "2026-12-02", 120)], options);
    expect(first.map((t) => [t.id, t.plannedDate, t.originalDate])).toEqual([
      ["a", "2026-12-02", "2026-12-01"],
      ["b", "2026-12-03", "2026-12-02"],
    ]);
    const second = reschedule(first, { ...options, today: "2026-12-04" });
    expect(second.map((t) => [t.id, t.plannedDate, t.originalDate])).toEqual([
      ["a", "2026-12-04", "2026-12-01"],
      ["b", "2026-12-05", "2026-12-02"],
    ]);
  });

  it("leaves untouched tasks without an originalDate", () => {
    const [untouched] = reschedule([task("a", "2026-12-05", 30)], options);
    expect(untouched).toEqual(task("a", "2026-12-05", 30));
  });

  it("orders tasks within a day by position after done tasks", () => {
    const result = reschedule(
      [task("done", "2026-12-02", 30, { status: "done", position: 4 }), task("x", "2026-12-01", 30, { position: 0 }), task("y", "2026-12-01", 30, { position: 1 })],
      options,
    );
    expect(result.filter((t) => t.status === "open").map((t) => [t.id, t.position])).toEqual([
      ["x", 5],
      ["y", 6],
    ]);
  });

  it("is idempotent", () => {
    const input = [
      task("m1", "2026-11-29", 90),
      task("m2", "2026-12-01", 45),
      task("f1", "2026-12-02", 120),
      task("f2", "2026-12-03", 75, { position: 0 }),
      task("f3", "2026-12-03", 45, { position: 1 }),
      task("d", "2026-12-04", 60, { status: "done" }),
    ];
    const once = reschedule(input, { ...options, restDays: ["2026-12-05"] });
    expect(reschedule(once, { ...options, restDays: ["2026-12-05"] })).toEqual(once);
  });
});
