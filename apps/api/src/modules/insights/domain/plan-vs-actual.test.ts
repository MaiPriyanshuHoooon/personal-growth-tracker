import { describe, expect, it } from "vitest";
import { planVsActual } from "./plan-vs-actual";

type Status = "open" | "done" | "skipped";
type Week = { weekNo: number; tasks: { minutes: number; status: Status }[] };

const t = (minutes: number, status: Status) => ({ minutes, status });

describe("planVsActual", () => {
  it.each<[string, Week[], { weekNo: number; plannedMin: number; doneMin: number }[]]>([
    ["no weeks", [], []],
    ["a week with no tasks", [{ weekNo: 1, tasks: [] }], [{ weekNo: 1, plannedMin: 0, doneMin: 0 }]],
    ["done, open and skipped are all planned; only done is done", [{ weekNo: 1, tasks: [t(60, "done"), t(30, "open"), t(45, "skipped"), t(15, "done")] }], [{ weekNo: 1, plannedMin: 150, doneMin: 75 }]],
    ["weeks come back sorted by weekNo", [
      { weekNo: 3, tasks: [t(20, "done")] },
      { weekNo: 1, tasks: [t(60, "open")] },
      { weekNo: 2, tasks: [t(40, "done"), t(40, "done")] },
    ], [
      { weekNo: 1, plannedMin: 60, doneMin: 0 },
      { weekNo: 2, plannedMin: 80, doneMin: 80 },
      { weekNo: 3, plannedMin: 20, doneMin: 20 },
    ]],
  ])("%s", (_label, weeks, expected) => {
    expect(planVsActual(weeks)).toEqual(expected);
  });
});
