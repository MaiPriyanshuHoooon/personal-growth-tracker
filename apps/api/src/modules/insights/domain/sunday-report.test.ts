import { describe, expect, it } from "vitest";
import { sundayReport } from "./sunday-report";

type Input = Parameters<typeof sundayReport>[0];

const SUNDAY = "2026-11-29";
const CRITERIA = ["correctness", "problem_solving", "communication", "depth", "hint_handling"] as const;
const scorecard = { criteria: Object.fromEntries(CRITERIA.map((name) => [name, { score: 3, evidence: "seen" }])) };
const completedMock = (at: string) => ({ status: "completed" as const, completedAt: new Date(at), scorecard });
const insight = { type: "cards_overdue" as const, severity: "warn" as const, data: { overdue: 12 } };

const full: Input = {
  activity: [
    { date: "2026-11-22", doneMin: 100, plannedMin: 100 },
    { date: "2026-11-23", doneMin: 60, plannedMin: 60 },
    { date: "2026-11-27", doneMin: 45, plannedMin: 60 },
    { date: "2026-11-29", doneMin: 30, plannedMin: 30 },
    { date: "2026-11-30", doneMin: 200, plannedMin: 200 },
  ],
  restDays: ["2026-11-28"],
  reviewLogs: [
    { cardId: "a", grade: "pass", reviewedOn: "2026-11-22" },
    { cardId: "a", grade: "pass", reviewedOn: "2026-11-23" },
    { cardId: "b", grade: "miss", reviewedOn: "2026-11-25" },
    { cardId: "b", grade: "pass", reviewedOn: "2026-11-29" },
    { cardId: "b", grade: "miss", reviewedOn: "2026-11-30" },
  ],
  mocks: [
    completedMock("2026-11-22T19:00:00.000Z"),
    completedMock("2026-11-24T05:00:00.000Z"),
    completedMock("2026-11-29T19:00:00.000Z"),
    { status: "active", completedAt: null, scorecard: null },
  ],
  tempoLogs: [
    { bpm: 100, clean: true, loggedOn: "2026-11-22" },
    { bpm: 90, clean: true, loggedOn: "2026-11-24" },
    { bpm: 120, clean: false, loggedOn: "2026-11-26" },
    { bpm: 85, clean: true, loggedOn: "2026-11-28" },
    { bpm: 130, clean: true, loggedOn: "2026-11-30" },
  ],
  insights: [insight],
};

describe("sundayReport", () => {
  it("sums Mon 11-23 to Sun 11-29 only", () => {
    expect(sundayReport(full, SUNDAY)).toEqual({
      week: { start: "2026-11-23", end: "2026-11-29" },
      doneMin: 135,
      plannedMin: 150,
      streak: 3,
      cardsReviewed: 3,
      recall: 2 / 3,
      mocks: 2,
      bestBpm: 90,
      insights: [insight],
    });
  });

  it("an empty week has zeros and nulls", () => {
    expect(sundayReport({ activity: [], restDays: [], reviewLogs: [], mocks: [], tempoLogs: [], insights: [] }, "2026-12-06")).toEqual({
      week: { start: "2026-11-30", end: "2026-12-06" },
      doneMin: 0,
      plannedMin: 0,
      streak: 0,
      cardsReviewed: 0,
      recall: null,
      mocks: 0,
      bestBpm: null,
      insights: [],
    });
  });

  it.each([["Mon 11-30", "2026-11-30"], ["Sat 11-28", "2026-11-28"], ["not a date", "sunday"]])("rejects %s", (_label, day) => {
    expect(() => sundayReport(full, day)).toThrow();
  });
});
