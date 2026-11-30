import type { AutoInsight } from "@pgt/contracts";
import { bpmFlat } from "../../guitar/index.js";

const LOW_RECALL = 0.6;
const MIN_REVIEWS_FOR_RECALL = 5;
const OVERDUE_LIMIT = 10;

type AutoInsightInput = {
  today: string;
  forecast: { daysAhead: number | null };
  streak: { current: number; atRisk: boolean };
  revision: { overdue: number; byTopic: { topic: string; recall: number; reviews: number }[] };
  timePatterns: { bestWindow: { startHour: number; endHour: number } | null };
  exercises: { name: string; logs: { bpm: number; clean: boolean; loggedOn: string }[] }[];
};

export const autoInsights = ({ today, forecast, streak, revision, timePatterns, exercises }: AutoInsightInput) => {
  const found: AutoInsight[] = [];
  if (forecast.daysAhead !== null && forecast.daysAhead < 0) {
    found.push({ type: "behind_goal", severity: "warn", data: { daysBehind: -forecast.daysAhead } });
  }
  if (streak.atRisk && streak.current > 0) {
    found.push({ type: "streak_at_risk", severity: "warn", data: { current: streak.current } });
  }
  for (const { topic, recall, reviews } of revision.byTopic) {
    if (recall < LOW_RECALL && reviews >= MIN_REVIEWS_FOR_RECALL) {
      found.push({ type: "low_recall_topic", severity: "warn", data: { topic, recall } });
    }
  }
  if (timePatterns.bestWindow) {
    found.push({ type: "best_window", severity: "info", data: { ...timePatterns.bestWindow } });
  }
  for (const exercise of exercises) {
    if (bpmFlat(exercise.logs, today)) found.push({ type: "bpm_flat", severity: "info", data: { exercise: exercise.name } });
  }
  if (revision.overdue > OVERDUE_LIMIT) {
    found.push({ type: "cards_overdue", severity: "warn", data: { overdue: revision.overdue } });
  }
  return found;
};
