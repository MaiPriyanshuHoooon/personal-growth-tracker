import { describe, expect, it } from "vitest";
import { mockTrend, skillRadar } from "./mock-trend";

const CRITERIA = ["correctness", "problem_solving", "communication", "depth", "hint_handling"] as const;

type Session = {
  status: "active" | "completed";
  completedAt: Date | null;
  scorecard: { criteria: Record<(typeof CRITERIA)[number], { score: number; evidence: string }> } | null;
};

const scored = (scores: number[]) => ({
  criteria: Object.fromEntries(CRITERIA.map((name, i) => [name, { score: scores[i]!, evidence: "seen" }])) as NonNullable<Session["scorecard"]>["criteria"],
});

const completed = (at: string, scores: number[]): Session => ({ status: "completed", completedAt: new Date(at), scorecard: scored(scores) });
const active = (): Session => ({ status: "active", completedAt: null, scorecard: null });

describe("mockTrend", () => {
  it.each<[string, Session[], { date: string; score: number }[]]>([
    ["no sessions", [], []],
    ["only an active session", [active()], []],
    ["a completed session without a scorecard", [{ status: "completed", completedAt: new Date("2026-11-27T04:00:00.000Z"), scorecard: null }], []],
    ["one completed session: mean of 4,3,5,2,3", [completed("2026-11-27T04:00:00.000Z", [4, 3, 5, 2, 3])], [{ date: "2026-11-27", score: 3.4 }]],
    ["IST date: 20:00 UTC on Sun 11-29 is Mon 11-30", [completed("2026-11-29T20:00:00.000Z", [5, 5, 5, 5, 5])], [{ date: "2026-11-30", score: 5 }]],
    ["sorted oldest first, active skipped", [
      completed("2026-11-29T20:00:00.000Z", [5, 5, 5, 5, 5]),
      active(),
      completed("2026-11-27T04:00:00.000Z", [4, 3, 5, 2, 3]),
    ], [{ date: "2026-11-27", score: 3.4 }, { date: "2026-11-30", score: 5 }]],
    ["two on one day stay separate", [
      completed("2026-11-27T04:00:00.000Z", [1, 1, 1, 1, 1]),
      completed("2026-11-27T09:00:00.000Z", [3, 3, 3, 3, 3]),
    ], [{ date: "2026-11-27", score: 1 }, { date: "2026-11-27", score: 3 }]],
  ])("%s", (_label, sessions, expected) => {
    expect(mockTrend(sessions)).toEqual(expected);
  });
});

describe("skillRadar", () => {
  const radar = (scores: number[]) => CRITERIA.map((criterion, i) => ({ criterion, score: scores[i]! }));

  it.each<[string, Session[], { criterion: string; score: number }[]]>([
    ["no completed sessions", [active()], []],
    ["one session", [completed("2026-11-27T04:00:00.000Z", [4, 3, 5, 2, 3])], radar([4, 3, 5, 2, 3])],
    ["two sessions average per criterion", [
      completed("2026-11-26T04:00:00.000Z", [4, 2, 5, 1, 3]),
      completed("2026-11-27T04:00:00.000Z", [2, 4, 3, 3, 5]),
    ], radar([3, 3, 4, 2, 4])],
    ["only the last 5 completed count", [
      completed("2026-11-20T04:00:00.000Z", [1, 1, 1, 1, 1]),
      ...["21", "22", "23", "24", "25"].map((d) => completed(`2026-11-${d}T04:00:00.000Z`, [4, 3, 5, 2, 3])),
      active(),
    ], radar([4, 3, 5, 2, 3])],
    ["last 5 by completedAt, not input order", [
      ...["21", "22", "23", "24", "25"].map((d) => completed(`2026-11-${d}T04:00:00.000Z`, [4, 3, 5, 2, 3])),
      completed("2026-11-20T04:00:00.000Z", [1, 1, 1, 1, 1]),
    ], radar([4, 3, 5, 2, 3])],
  ])("%s", (_label, sessions, expected) => {
    expect(skillRadar(sessions)).toEqual(expected);
  });
});
