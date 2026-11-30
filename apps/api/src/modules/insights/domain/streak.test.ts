import { describe, expect, it } from "vitest";
import { streak } from "./streak";

type Day = { date: string; minutes: number };

const TODAY = "2026-11-30";

const addDays = (isoDate: string, days: number) =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const active = (from: string, count: number, minutes = 45): Day[] =>
  Array.from({ length: count }, (_, i) => ({ date: addDays(from, i), minutes }));

const on = (date: string, minutes = 45): Day => ({ date, minutes });

type Expected = { current: number; longest: number; freezes: number; atRisk: boolean };

describe("streak", () => {
  it.each<[string, Day[], string[], Expected]>([
    ["nothing logged", [], [], { current: 0, longest: 0, freezes: 0, atRisk: true }],
    ["active Sun 11-29 only", [on("2026-11-29")], [], { current: 1, longest: 1, freezes: 0, atRisk: true }],
    ["active Sun 11-29 and today", [on("2026-11-29"), on(TODAY)], [], { current: 2, longest: 2, freezes: 0, atRisk: false }],
    ["active today only", [on(TODAY)], [], { current: 1, longest: 1, freezes: 0, atRisk: false }],
    ["29 min yesterday is below the threshold", [on("2026-11-29", 29)], [], { current: 0, longest: 0, freezes: 0, atRisk: true }],
    ["exactly 30 min yesterday counts", [on("2026-11-29", 30)], [], { current: 1, longest: 1, freezes: 0, atRisk: true }],
    ["29 min today leaves today at risk", [on("2026-11-29"), on(TODAY, 29)], [], { current: 1, longest: 1, freezes: 0, atRisk: true }],
    ["a missed Thu 11-26 breaks the run; the 7th active day still earns a freeze", [...active("2026-11-20", 6), ...active("2026-11-27", 3)], [], { current: 3, longest: 6, freezes: 1, atRisk: true }],
    ["rest on Sat 11-28 bridges and counts", [on("2026-11-27"), on("2026-11-29")], ["2026-11-28"], { current: 3, longest: 3, freezes: 0, atRisk: true }],
    ["7 active days earn a freeze that covers missed Sat 11-28", [...active("2026-11-21", 7), on("2026-11-29")], [], { current: 9, longest: 9, freezes: 0, atRisk: true }],
    ["6 active days earn nothing, so missed Sat 11-28 breaks; the 7th on Sun 11-29 earns one", [...active("2026-11-22", 6), on("2026-11-29")], [], { current: 1, longest: 6, freezes: 1, atRisk: true }],
    ["7 active days and nothing missed keep the freeze", active("2026-11-23", 7), [], { current: 7, longest: 7, freezes: 1, atRisk: true }],
    ["22 active days hold at most 2 freezes", active("2026-11-08", 22), [], { current: 22, longest: 22, freezes: 2, atRisk: true }],
    ["14 active days cover two missed days", [...active("2026-11-13", 14), on("2026-11-29")], [], { current: 17, longest: 17, freezes: 0, atRisk: true }],
    ["the third missed day breaks after two freezes", [...active("2026-11-12", 14), on("2026-11-29")], [], { current: 1, longest: 16, freezes: 0, atRisk: true }],
    ["rest days do not earn freezes", active("2026-11-23", 6), ["2026-11-29"], { current: 7, longest: 7, freezes: 0, atRisk: true }],
    ["today not active does not use a freeze", active("2026-11-23", 7), [], { current: 7, longest: 7, freezes: 1, atRisk: true }],
  ])("%s", (_label, days, restDays, expected) => {
    const result = streak({ days, restDays, today: TODAY });
    expect({ current: result.current, longest: result.longest, freezes: result.freezes, atRisk: result.atRisk }).toEqual(expected);
  });

  it.each<[number, number, number]>([
    [60, 45, 0],
    [60, 60, 1],
    [15, 15, 1],
  ])("threshold %i with %i min yesterday -> current %i", (thresholdMin, minutes, current) => {
    expect(streak({ days: [on("2026-11-29", minutes)], restDays: [], today: TODAY, thresholdMin }).current).toBe(current);
  });

  it.each<[string, Day[], string[], { date: string; state: string }[]]>([
    ["rest", [on("2026-11-27"), on("2026-11-29")], ["2026-11-28"], [
      { date: "2026-11-27", state: "active" },
      { date: "2026-11-28", state: "rest" },
      { date: "2026-11-29", state: "active" },
    ]],
    ["frozen then missed", [...active("2026-11-12", 14), on("2026-11-29")], [], [
      { date: "2026-11-25", state: "active" },
      { date: "2026-11-26", state: "frozen" },
      { date: "2026-11-27", state: "frozen" },
      { date: "2026-11-28", state: "missed" },
      { date: "2026-11-29", state: "active" },
    ]],
    ["below threshold is missed", [on("2026-11-27"), on("2026-11-28", 10), on("2026-11-29")], [], [
      { date: "2026-11-27", state: "active" },
      { date: "2026-11-28", state: "missed" },
      { date: "2026-11-29", state: "active" },
    ]],
  ])("states: %s", (_label, days, restDays, expected) => {
    const { states } = streak({ days, restDays, today: TODAY });
    for (const entry of expected) expect(states).toContainEqual(entry);
    const dates = states.map((s) => s.date);
    expect(dates).toEqual([...dates].sort());
  });
});
