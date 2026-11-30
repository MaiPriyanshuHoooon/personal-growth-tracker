import { describe, expect, it } from "vitest";
import { autoInsights } from "./auto-insights";

type Log = { bpm: number; clean: boolean; loggedOn: string };
type Input = Parameters<typeof autoInsights>[0];

const clean = (bpm: number, loggedOn: string): Log => ({ bpm, clean: true, loggedOn });

const quiet: Input = {
  today: "2026-11-30",
  forecast: { daysAhead: 10 },
  streak: { current: 5, atRisk: false },
  revision: { overdue: 3, byTopic: [{ topic: "Graphs", recall: 0.9, reviews: 10 }] },
  timePatterns: { bestWindow: null },
  exercises: [{ name: "Spider walk", logs: [clean(80, "2026-11-01"), clean(85, "2026-11-25")] }],
};

describe("autoInsights", () => {
  it("returns nothing when all is well", () => {
    expect(autoInsights(quiet)).toEqual([]);
  });

  it.each<[string, Partial<Input>, string, { severity: "info" | "warn"; data: Record<string, unknown> } | null]>([
    ["12 days behind", { forecast: { daysAhead: -12 } }, "behind_goal", { severity: "warn", data: { daysBehind: 12 } }],
    ["exactly on the goal", { forecast: { daysAhead: 0 } }, "behind_goal", null],
    ["no forecast yet", { forecast: { daysAhead: null } }, "behind_goal", null],
    ["at risk with a 5-day streak", { streak: { current: 5, atRisk: true } }, "streak_at_risk", { severity: "warn", data: { current: 5 } }],
    ["at risk with no streak to lose", { streak: { current: 0, atRisk: true } }, "streak_at_risk", null],
    ["Graphs recall 0.5 over 5 reviews", { revision: { overdue: 3, byTopic: [{ topic: "Graphs", recall: 0.5, reviews: 5 }] } }, "low_recall_topic", { severity: "warn", data: { topic: "Graphs", recall: 0.5 } }],
    ["Graphs recall 0.5 over only 4 reviews", { revision: { overdue: 3, byTopic: [{ topic: "Graphs", recall: 0.5, reviews: 4 }] } }, "low_recall_topic", null],
    ["Graphs recall exactly 0.6", { revision: { overdue: 3, byTopic: [{ topic: "Graphs", recall: 0.6, reviews: 10 }] } }, "low_recall_topic", null],
    ["a best window 06-08", { timePatterns: { bestWindow: { startHour: 6, endHour: 8 } } }, "best_window", { severity: "info", data: { startHour: 6, endHour: 8 } }],
    ["Spider walk flat for 14 days", { exercises: [{ name: "Spider walk", logs: [clean(80, "2026-11-01")] }] }, "bpm_flat", { severity: "info", data: { exercise: "Spider walk" } }],
    ["Spider walk rose on Wed 11-25", { exercises: [{ name: "Spider walk", logs: [clean(80, "2026-11-01"), clean(85, "2026-11-25")] }] }, "bpm_flat", null],
    ["Spider walk only logged inside the window", { exercises: [{ name: "Spider walk", logs: [clean(80, "2026-11-25")] }] }, "bpm_flat", null],
    ["11 cards overdue", { revision: { overdue: 11, byTopic: [] } }, "cards_overdue", { severity: "warn", data: { overdue: 11 } }],
    ["10 cards overdue", { revision: { overdue: 10, byTopic: [] } }, "cards_overdue", null],
  ])("%s -> %s", (_label, patch, type, expected) => {
    const found = autoInsights({ ...quiet, ...patch }).filter((insight) => insight.type === type);
    expect(found).toEqual(expected ? [{ type, ...expected }] : []);
  });

  it("raises one low_recall_topic per weak topic", () => {
    const byTopic = [
      { topic: "Graphs", recall: 0.4, reviews: 5 },
      { topic: "Heaps", recall: 0.9, reviews: 9 },
      { topic: "Tries", recall: 0.2, reviews: 6 },
    ];
    const topics = autoInsights({ ...quiet, revision: { overdue: 0, byTopic } })
      .filter((insight) => insight.type === "low_recall_topic")
      .map((insight) => insight.data.topic);
    expect(topics).toEqual(["Graphs", "Tries"]);
  });

  it("raises one bpm_flat per flat exercise", () => {
    const exercises = [
      { name: "Spider walk", logs: [clean(80, "2026-11-01")] },
      { name: "Alt picking", logs: [clean(90, "2026-11-01"), clean(95, "2026-11-28")] },
      { name: "Legato", logs: [clean(70, "2026-10-01"), clean(70, "2026-11-29")] },
    ];
    const names = autoInsights({ ...quiet, exercises }).filter((insight) => insight.type === "bpm_flat").map((insight) => insight.data.exercise);
    expect(names).toEqual(["Spider walk", "Legato"]);
  });
});
