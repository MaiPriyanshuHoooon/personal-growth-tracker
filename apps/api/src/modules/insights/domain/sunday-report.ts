import type { AutoInsight } from "@pgt/contracts";
import { addDays, weekdayOf } from "../../planning/index.js";
import { bestCleanBpm } from "../../guitar/index.js";
import { istDateOf } from "./dates.js";
import { streak } from "./streak.js";

const SUNDAY = 0;
const WEEK_DAYS = 7;

type SundayReportInput = {
  activity: { date: string; doneMin: number; plannedMin: number }[];
  restDays: string[];
  reviewLogs: { cardId: string; grade: "pass" | "miss"; reviewedOn: string }[];
  mocks: { status: "active" | "completed"; completedAt: Date | null; scorecard: unknown }[];
  tempoLogs: { bpm: number; clean: boolean; loggedOn: string }[];
  insights: AutoInsight[];
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export const sundayReport = (input: SundayReportInput, sunday: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sunday) || weekdayOf(sunday) !== SUNDAY) throw new Error("Week must end on a Sunday");
  const start = addDays(sunday, -(WEEK_DAYS - 1));
  const inWeek = (date: string) => date >= start && date <= sunday;
  const weekActivity = input.activity.filter((day) => inWeek(day.date));
  const weekReviews = input.reviewLogs.filter((log) => inWeek(log.reviewedOn));
  return {
    week: { start, end: sunday },
    doneMin: sum(weekActivity.map((day) => day.doneMin)),
    plannedMin: sum(weekActivity.map((day) => day.plannedMin)),
    streak: streak({
      days: input.activity.filter((day) => day.date <= sunday).map((day) => ({ date: day.date, minutes: day.doneMin })),
      restDays: input.restDays,
      today: sunday,
    }).current,
    cardsReviewed: weekReviews.length,
    recall: weekReviews.length ? weekReviews.filter((log) => log.grade === "pass").length / weekReviews.length : null,
    mocks: input.mocks.filter((mock) => mock.status === "completed" && mock.completedAt && inWeek(istDateOf(mock.completedAt))).length,
    bestBpm: bestCleanBpm(input.tempoLogs.filter((log) => inWeek(log.loggedOn))),
    insights: input.insights,
  };
};
