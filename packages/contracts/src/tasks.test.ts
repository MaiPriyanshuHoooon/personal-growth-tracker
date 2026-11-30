import { describe, expect, it } from "vitest";
import { RESOURCES, Task, TaskCreate, TasksRange, TasksRangeResponse, TodayResponse, resourceForTask, resourcesForPhase } from "./index";

type Row = [label: string, input: unknown, ok: boolean];

const TRACK_ID = "11111111-1111-4111-8111-111111111111";
const valid = { trackId: TRACK_ID, plannedDate: "2026-11-30", minutes: 30, title: "Active recall" };

const taskJson = {
  id: "22222222-2222-4222-8222-222222222222",
  trackId: TRACK_ID,
  plannedDate: "2026-11-30",
  startLocal: "07:30",
  minutes: 30,
  title: "Active recall",
  position: 0,
  status: "open",
  completedAt: null,
  originalDate: null,
  createdAt: "2026-11-30T00:00:00.000Z",
  updatedAt: "2026-11-30T00:00:00.000Z",
};

describe("TaskCreate", () => {
  it.each<Row>([
    ["minimal valid input", valid, true],
    ["with startLocal", { ...valid, startLocal: "07:30" }, true],
    ["startLocal midnight", { ...valid, startLocal: "00:00" }, true],
    ["startLocal 23:59", { ...valid, startLocal: "23:59" }, true],
    ["minutes at 1", { ...valid, minutes: 1 }, true],
    ["minutes at 600", { ...valid, minutes: 600 }, true],
    ["title at 120 chars", { ...valid, title: "a".repeat(120) }, true],
    ["leap day", { ...valid, plannedDate: "2028-02-29" }, true],
    ["minutes 0", { ...valid, minutes: 0 }, false],
    ["minutes 601", { ...valid, minutes: 601 }, false],
    ["fractional minutes", { ...valid, minutes: 1.5 }, false],
    ["minutes as string", { ...valid, minutes: "30" }, false],
    ["empty title", { ...valid, title: "" }, false],
    ["whitespace-only title", { ...valid, title: "   " }, false],
    ["title over 120 chars", { ...valid, title: "a".repeat(121) }, false],
    ["missing title", { trackId: TRACK_ID, plannedDate: "2026-11-30", minutes: 30 }, false],
    ["non-uuid trackId", { ...valid, trackId: "abc" }, false],
    ["missing trackId", { plannedDate: "2026-11-30", minutes: 30, title: "x" }, false],
    ["plannedDate with time", { ...valid, plannedDate: "2026-11-30T00:00:00Z" }, false],
    ["plannedDate month 13", { ...valid, plannedDate: "2026-13-01" }, false],
    ["plannedDate Feb 30", { ...valid, plannedDate: "2026-02-30" }, false],
    ["plannedDate non-leap Feb 29", { ...valid, plannedDate: "2026-02-29" }, false],
    ["plannedDate day-first", { ...valid, plannedDate: "30-11-2026" }, false],
    ["startLocal 24:00", { ...valid, startLocal: "24:00" }, false],
    ["startLocal single-digit hour", { ...valid, startLocal: "9:00" }, false],
    ["startLocal 12:60", { ...valid, startLocal: "12:60" }, false],
    ["startLocal with seconds", { ...valid, startLocal: "07:30:00" }, false],
  ])("%s: %j -> valid %s", (_label, input, ok) => {
    expect(TaskCreate.safeParse(input).success).toBe(ok);
  });
});

describe("Task", () => {
  it.each<Row>([
    ["open task", taskJson, true],
    ["done task", { ...taskJson, status: "done", completedAt: "2026-11-30T03:00:00.000Z" }, true],
    ["skipped task", { ...taskJson, status: "skipped" }, true],
    ["no start time", { ...taskJson, startLocal: null }, true],
    ["moved task", { ...taskJson, originalDate: "2026-11-29" }, true],
    ["with a detail", { ...taskJson, detail: "LLM fundamentals" }, true],
    ["with a null detail", { ...taskJson, detail: null }, true],
    ["a numeric detail", { ...taskJson, detail: 7 }, false],
    ["bad status", { ...taskJson, status: "pending" }, false],
    ["bad id", { ...taskJson, id: "nope" }, false],
    ["bad plannedDate", { ...taskJson, plannedDate: "2026/11/30" }, false],
  ])("%s: %j -> valid %s", (_label, input, ok) => {
    expect(Task.safeParse(input).success).toBe(ok);
  });

  it("keeps detail when parsing", () => {
    expect(Task.parse({ ...taskJson, detail: "Recall: APIs" }).detail).toBe("Recall: APIs");
  });

  it("coerces completedAt to a Date", () => {
    const task = Task.parse({ ...taskJson, status: "done", completedAt: "2026-11-30T03:00:00.000Z" });
    expect(task.completedAt).toBeInstanceOf(Date);
    expect(task.createdAt).toBeInstanceOf(Date);
  });
});

describe("TodayResponse", () => {
  const totals = { plannedMinutes: 30, doneMinutes: 0, doneCount: 0, totalCount: 1 };

  it.each<Row>([
    ["one task", { date: "2026-11-30", tasks: [taskJson], totals }, true],
    ["empty day", { date: "2026-11-30", tasks: [], totals: { plannedMinutes: 0, doneMinutes: 0, doneCount: 0, totalCount: 0 } }, true],
    ["bad date", { date: "tomorrow", tasks: [], totals }, false],
    ["missing totals", { date: "2026-11-30", tasks: [] }, false],
    ["negative minutes", { date: "2026-11-30", tasks: [], totals: { ...totals, doneMinutes: -1 } }, false],
    ["bad task", { date: "2026-11-30", tasks: [{ id: "x" }], totals }, false],
  ])("%s: %j -> valid %s", (_label, input, ok) => {
    expect(TodayResponse.safeParse(input).success).toBe(ok);
  });
});

describe("TasksRange", () => {
  it.each<Row>([
    ["a single day", { from: "2026-11-30", to: "2026-11-30" }, true],
    ["a week", { from: "2026-11-30", to: "2026-12-06" }, true],
    ["exactly 42 days", { from: "2026-11-30", to: "2027-01-10" }, true],
    ["43 days", { from: "2026-11-30", to: "2027-01-11" }, false],
    ["from after to", { from: "2026-12-01", to: "2026-11-30" }, false],
    ["missing from", { to: "2026-11-30" }, false],
    ["missing to", { from: "2026-11-30" }, false],
    ["an invalid date", { from: "2026-02-30", to: "2026-03-01" }, false],
    ["a wrong format", { from: "30-11-2026", to: "2026-11-30" }, false],
  ])("%s -> %s", (_label, input, ok) => {
    expect(TasksRange.safeParse(input).success).toBe(ok);
  });
});

describe("TasksRangeResponse", () => {
  it.each<Row>([
    ["days with tasks", { days: [{ date: "2026-11-30", tasks: [{ ...taskJson, detail: "APIs" }] }] }, true],
    ["an empty day", { days: [{ date: "2026-12-01", tasks: [] }] }, true],
    ["no days", { days: [] }, true],
    ["a bad date", { days: [{ date: "2026-13-01", tasks: [] }] }, false],
    ["a malformed task", { days: [{ date: "2026-11-30", tasks: [{ id: "nope" }] }] }, false],
    ["a bare array", [{ date: "2026-11-30", tasks: [] }], false],
  ])("%s -> %s", (_label, input, ok) => {
    expect(TasksRangeResponse.safeParse(input).success).toBe(ok);
  });
});

describe("resourceForTask", () => {
  it.each([
    ["AI course", RESOURCES.aiCourse],
    ["Google Skills", RESOURCES.googleSkills],
    ["DSA", RESOURCES.dsa],
    ["Backend", RESOURCES.backend],
    ["Backend project", RESOURCES.backend],
    ["System design", RESOURCES.systemDesign],
    ["Mocks and interview prep", RESOURCES.dsa],
    ["Recall", null],
    ["Notes", null],
    ["Read chapter", null],
  ])("%s -> %o", (title, resource) => {
    expect(resourceForTask(title)).toEqual(resource);
  });
});

describe("resourcesForPhase", () => {
  it.each([
    [1, [RESOURCES.aiCourse, RESOURCES.googleSkills]],
    [2, [RESOURCES.dsa, RESOURCES.backend, RESOURCES.systemDesign]],
    [3, [RESOURCES.dsa, RESOURCES.systemDesign, RESOURCES.backend]],
    [4, [RESOURCES.dsa, RESOURCES.systemDesign]],
    [9, []],
  ])("phase %i -> %o", (phase, resources) => {
    expect(resourcesForPhase(phase)).toEqual(resources);
  });

  it("names every resource, links only the public ones", () => {
    expect(Object.values(RESOURCES).map((r) => [r.name, r.url])).toEqual([
      ["Padho with Pratyush · AI Engineer", null],
      ["Google Skills · Develop Agents with ADK", null],
      ["Padho with Pratyush · DSA Patterns 2025", null],
      ["roadmap.sh · Backend", "https://roadmap.sh/backend"],
      ["System Design Primer", "https://github.com/donnemartin/system-design-primer"],
    ]);
  });
});
