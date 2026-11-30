import { describe, expect, it } from "vitest";
import { GOAL_DATE, forecast } from "./forecast";

type Day = { date: string; plannedDoneMin: number };

const TODAY = "2026-11-30";

const addDays = (isoDate: string, days: number) =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const run = (from: string, count: number, minutes: number): Day[] =>
  Array.from({ length: count }, (_, i) => ({ date: addDays(from, i), plannedDoneMin: minutes }));

const alternating = (from: string, count: number, a: number, b: number): Day[] =>
  Array.from({ length: count }, (_, i) => ({ date: addDays(from, i), plannedDoneMin: i % 2 === 0 ? a : b }));

const steady = run("2026-11-16", 14, 60);

describe("forecast", () => {
  it("targets the 2027-07-25 goal", () => {
    expect(GOAL_DATE).toBe("2027-07-25");
    expect(forecast({ remainingMin: 600, history: steady, today: TODAY, restDays: [] }).goal).toBe("2027-07-25");
  });

  it.each<[string, number, Day[], string[], number, string, number]>([
    ["steady 60 a day from Mon 11-16 to Sun 11-29", 590, steady, [], 60, "2026-12-10", 227],
    ["rest on Sat 12-05 and Sun 12-06 is skipped ahead", 590, steady, ["2026-12-05", "2026-12-06"], 60, "2026-12-12", 225],
    ["rest on Sun 11-22 is skipped in the window", 590, run("2026-11-15", 15, 60).map((d) => (d.date === "2026-11-22" ? { ...d, plannedDoneMin: 600 } : d)), ["2026-11-22"], 60, "2026-12-10", 227],
    ["only the last 14 available days count", 590, [...run("2026-11-10", 6, 1000), ...steady], [], 60, "2026-12-10", 227],
    ["today is not counted", 590, [...steady, { date: TODAY, plannedDoneMin: 1000 }], [], 60, "2026-12-10", 227],
    ["remaining rounds up to whole days", 601, steady, [], 60, "2026-12-11", 226],
    ["slow pace finishes after the goal", 599, run("2026-11-16", 14, 2), [], 2, "2027-09-26", -63],
    ["EWMA seeds with the oldest day: 60 then 120 -> 68", 670, [{ date: "2026-11-28", plannedDoneMin: 60 }, { date: "2026-11-29", plannedDoneMin: 120 }], [], 68, "2026-12-10", 227],
    ["a zero on Sun 11-29 pulls pace to 52", 510, steady.filter((d) => d.date !== "2026-11-29").concat({ date: "2026-11-29", plannedDoneMin: 0 }), [], 52, "2026-12-10", 227],
  ])("%s", (_label, remainingMin, history, restDays, pace, finish, daysAhead) => {
    const result = forecast({ remainingMin, history, today: TODAY, restDays });
    expect(result.pace).toBeCloseTo(pace, 6);
    expect({ finish: result.finish, daysAhead: result.daysAhead }).toEqual({ finish, daysAhead });
  });

  it("a gap with no entry on Sun 11-29 counts as 0", () => {
    const result = forecast({ remainingMin: 510, history: steady.filter((d) => d.date !== "2026-11-29"), today: TODAY, restDays: [] });
    expect(result.pace).toBeCloseTo(52, 6);
  });

  it.each<[string, Day[], number, string | null, string | null]>([
    ["steady pace has a zero-width band", steady, 590, "2026-12-10", "2026-12-10"],
    ["30/90 alternating: early from p75 = 90, late from p25 = 30", alternating("2026-11-16", 14, 30, 90), 890, "2026-12-10", "2026-12-30"],
    ["p25 of 0 has no late date", [...run("2026-11-16", 7, 0), ...run("2026-11-23", 7, 60)], 590, "2026-12-10", null],
  ])("band: %s", (_label, history, remainingMin, early, late) => {
    const result = forecast({ remainingMin, history, today: TODAY, restDays: [] });
    expect({ early: result.early, late: result.late }).toEqual({ early, late });
  });

  it("the finish date sits inside the band", () => {
    const result = forecast({ remainingMin: 890, history: alternating("2026-11-16", 14, 30, 90), today: TODAY, restDays: [] });
    expect(result.finish).not.toBeNull();
    expect(result.finish! >= result.early!).toBe(true);
    expect(result.finish! <= result.late!).toBe(true);
  });

  it.each<[string, Day[], string[]]>([
    ["no history", [], []],
    ["14 days of nothing", run("2026-11-16", 14, 0), []],
    ["only rest days logged", run("2026-11-28", 2, 90), ["2026-11-28", "2026-11-29"]],
  ])("pace 0 with %s gives no finish", (_label, history, restDays) => {
    expect(forecast({ remainingMin: 600, history, today: TODAY, restDays })).toEqual({
      pace: 0,
      finish: null,
      early: null,
      late: null,
      goal: "2027-07-25",
      daysAhead: null,
    });
  });
});
