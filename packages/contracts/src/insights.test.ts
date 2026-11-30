import { describe, expect, it } from "vitest";
import { AUTO_INSIGHT_TYPES, AutoInsight, InsightsCharts, InsightsSummary, RestDayCreate, SundayReport } from "./index";

type Row = [label: string, input: unknown, ok: boolean];

const forecast = { pace: 60, finish: "2026-12-10", early: "2026-12-08", late: "2026-12-14", goal: "2027-07-25", daysAhead: 227 };
const streak = {
  current: 4,
  longest: 9,
  freezes: 1,
  atRisk: true,
  states: [
    { date: "2026-11-28", state: "rest" },
    { date: "2026-11-29", state: "active" },
  ],
};
const revision = { due: 2, overdue: 1, recall30d: 0.75, byTopic: [{ topic: "Graphs", recall: 0.5, reviews: 6 }] };
const insight = { type: "behind_goal", severity: "warn", data: { daysBehind: 12 } };
const summary = { forecast, streak, revision, insights: [insight] };

const START_HOURS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
const charts = {
  planVsActual: [{ weekNo: 1, plannedMin: 600, doneMin: 450 }],
  mockTrend: [{ date: "2026-11-27", score: 3.4 }],
  skillRadar: [
    { criterion: "correctness", score: 4 },
    { criterion: "problem_solving", score: 3 },
    { criterion: "communication", score: 5 },
    { criterion: "depth", score: 2 },
    { criterion: "hint_handling", score: 3 },
  ],
  timePatterns: { buckets: START_HOURS.map((startHour) => ({ startHour, minutes: startHour === 6 ? 45 : 0 })), bestWindow: { startHour: 6, endHour: 8 } },
  constellation: [{ topic: "Graphs", mastered: true, brightness: 1 }],
};

const report = {
  week: { start: "2026-11-23", end: "2026-11-29" },
  doneMin: 135,
  plannedMin: 150,
  streak: 3,
  cardsReviewed: 6,
  recall: 0.83,
  mocks: 1,
  bestBpm: 90,
  insights: [insight],
};

describe("AutoInsight", () => {
  it("lists the six insight types", () => {
    expect(AUTO_INSIGHT_TYPES).toEqual(["behind_goal", "streak_at_risk", "low_recall_topic", "best_window", "bpm_flat", "cards_overdue"]);
  });

  it.each<Row>([
    ...AUTO_INSIGHT_TYPES.map((type): Row => [`type ${type}`, { ...insight, type }, true]),
    ["severity info", { ...insight, severity: "info" }, true],
    ["empty data", { ...insight, data: {} }, true],
    ["unknown type", { ...insight, type: "on_fire" }, false],
    ["severity error", { ...insight, severity: "error" }, false],
    ["missing data", { type: "behind_goal", severity: "warn" }, false],
    ["data as a string", { ...insight, data: "12 days" }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(AutoInsight.safeParse(input).success).toBe(ok);
  });
});

describe("InsightsSummary", () => {
  it.each<Row>([
    ["full summary", summary, true],
    ["no forecast yet", { ...summary, forecast: { ...forecast, pace: 0, finish: null, early: null, late: null, daysAhead: null } }, true],
    ["behind the goal", { ...summary, forecast: { ...forecast, daysAhead: -63 } }, true],
    ["no reviews yet", { ...summary, revision: { ...revision, recall30d: null, byTopic: [] } }, true],
    ["no insights", { ...summary, insights: [] }, true],
    ["frozen and missed states", { ...summary, streak: { ...streak, states: [{ date: "2026-11-27", state: "frozen" }, { date: "2026-11-28", state: "missed" }] } }, true],
    ["unknown day state", { ...summary, streak: { ...streak, states: [{ date: "2026-11-28", state: "sick" }] } }, false],
    ["3 freezes", { ...summary, streak: { ...streak, freezes: 3 } }, false],
    ["negative streak", { ...summary, streak: { ...streak, current: -1 } }, false],
    ["negative pace", { ...summary, forecast: { ...forecast, pace: -1 } }, false],
    ["bad finish date", { ...summary, forecast: { ...forecast, finish: "2026-02-30" } }, false],
    ["recall above 1", { ...summary, revision: { ...revision, recall30d: 1.2 } }, false],
    ["topic recall below 0", { ...summary, revision: { ...revision, byTopic: [{ topic: "Graphs", recall: -0.1, reviews: 1 }] } }, false],
    ["a bad insight", { ...summary, insights: [{ ...insight, type: "nope" }] }, false],
    ["missing streak", { forecast, revision, insights: [] }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(InsightsSummary.safeParse(input).success).toBe(ok);
  });
});

describe("InsightsCharts", () => {
  it.each<Row>([
    ["full charts", charts, true],
    ["all empty", { planVsActual: [], mockTrend: [], skillRadar: [], timePatterns: { buckets: [], bestWindow: null }, constellation: [] }, true],
    ["mock score above 5", { ...charts, mockTrend: [{ date: "2026-11-27", score: 5.5 }] }, false],
    ["mock score below 1", { ...charts, mockTrend: [{ date: "2026-11-27", score: 0.5 }] }, false],
    ["unknown criterion", { ...charts, skillRadar: [{ criterion: "charisma", score: 3 }] }, false],
    ["odd bucket hour", { ...charts, timePatterns: { buckets: [{ startHour: 7, minutes: 10 }], bestWindow: null } }, false],
    ["bucket hour 24", { ...charts, timePatterns: { buckets: [{ startHour: 24, minutes: 10 }], bestWindow: null } }, false],
    ["negative minutes", { ...charts, planVsActual: [{ weekNo: 1, plannedMin: 60, doneMin: -5 }] }, false],
    ["brightness above 1", { ...charts, constellation: [{ topic: "Graphs", mastered: true, brightness: 1.5 }] }, false],
    ["missing constellation", { ...charts, constellation: undefined }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(InsightsCharts.safeParse(input).success).toBe(ok);
  });
});

describe("SundayReport", () => {
  it.each<Row>([
    ["full report", report, true],
    ["empty week", { ...report, doneMin: 0, plannedMin: 0, streak: 0, cardsReviewed: 0, recall: null, mocks: 0, bestBpm: null, insights: [] }, true],
    ["bad week start", { ...report, week: { start: "23-11-2026", end: "2026-11-29" } }, false],
    ["negative done minutes", { ...report, doneMin: -1 }, false],
    ["fractional mocks", { ...report, mocks: 1.5 }, false],
    ["recall above 1", { ...report, recall: 1.1 }, false],
    ["bpm as a string", { ...report, bestBpm: "90" }, false],
    ["missing insights", { ...report, insights: undefined }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(SundayReport.safeParse(input).success).toBe(ok);
  });
});

describe("RestDayCreate", () => {
  it.each<Row>([
    ["a date", { date: "2026-12-05" }, true],
    ["leap day", { date: "2028-02-29" }, true],
    ["impossible date", { date: "2026-02-30" }, false],
    ["day-first date", { date: "05-12-2026" }, false],
    ["a word", { date: "tomorrow" }, false],
    ["empty string", { date: "" }, false],
    ["missing date", {}, false],
    ["a bare string", "2026-12-05", false],
    ["an array", [{ date: "2026-12-05" }], false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(RestDayCreate.safeParse(input).success).toBe(ok);
  });
});
