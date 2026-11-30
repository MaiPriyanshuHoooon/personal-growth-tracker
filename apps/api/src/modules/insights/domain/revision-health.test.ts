import { describe, expect, it } from "vitest";
import { revisionHealth } from "./revision-health";

type Pool = "active" | "monthly";
type CardRow = { id: string; topic: string; dueOn: string; pool: Pool };
type LogRow = { cardId: string; grade: "pass" | "miss"; reviewedOn: string };

const TODAY = "2026-11-30";

const card = (id: string, topic: string, dueOn = "2026-12-10", pool: Pool = "active"): CardRow => ({ id, topic, dueOn, pool });
const log = (cardId: string, grade: "pass" | "miss", reviewedOn = "2026-11-28"): LogRow => ({ cardId, grade, reviewedOn });

const graphs = [card("g1", "Graphs"), card("g2", "Graphs")];
const heaps = [card("h1", "Heaps")];

describe("revisionHealth", () => {
  it("is empty with no cards or reviews", () => {
    expect(revisionHealth([], [], TODAY)).toEqual({ due: 0, overdue: 0, recall30d: null, byTopic: [] });
  });

  it.each<[string, CardRow[], number, number]>([
    ["due today", [card("a", "Graphs", TODAY)], 1, 0],
    ["due yesterday is overdue", [card("a", "Graphs", "2026-11-29")], 0, 1],
    ["due a month ago is overdue", [card("a", "Graphs", "2026-10-30")], 0, 1],
    ["due tomorrow is neither", [card("a", "Graphs", "2026-12-01")], 0, 0],
    ["monthly cards count too", [card("a", "Graphs", TODAY, "monthly"), card("b", "Graphs", "2026-11-20", "monthly")], 1, 1],
    ["a mix", [card("a", "G", TODAY), card("b", "G", "2026-11-29"), card("c", "G", "2026-11-01"), card("d", "G", "2026-12-01")], 1, 2],
  ])("%s -> due %i, overdue %i", (_label, cards, due, overdue) => {
    expect(revisionHealth([], cards, TODAY)).toMatchObject({ due, overdue });
  });

  it.each<[string, LogRow[], number | null]>([
    ["no reviews", [], null],
    ["3 pass 1 miss", [log("g1", "pass"), log("g2", "pass"), log("g1", "miss"), log("h1", "pass")], 0.75],
    ["all miss", [log("g1", "miss"), log("h1", "miss")], 0],
    ["today counts", [log("g1", "pass", TODAY)], 1],
    ["Sun 11-01 is day 30 and counts", [log("g1", "pass", "2026-11-01"), log("g1", "miss")], 0.5],
    ["Sat 10-31 is outside the 30 days", [log("g1", "miss", "2026-10-31"), log("g1", "pass")], 1],
    ["only reviews older than 30 days", [log("g1", "pass", "2026-10-01")], null],
  ])("recall30d with %s -> %s", (_label, logs, recall30d) => {
    expect(revisionHealth(logs, [...graphs, ...heaps], TODAY).recall30d).toBe(recall30d);
  });

  it("byTopic groups reviews by card topic, sorted by topic", () => {
    const logs = [log("h1", "pass"), log("g1", "pass"), log("g2", "miss"), log("g1", "miss", "2026-10-31")];
    expect(revisionHealth(logs, [...heaps, ...graphs], TODAY).byTopic).toEqual([
      { topic: "Graphs", recall: 0.5, reviews: 2 },
      { topic: "Heaps", recall: 1, reviews: 1 },
    ]);
  });

  it("byTopic leaves out topics with no reviews in the 30 days", () => {
    expect(revisionHealth([log("g1", "pass")], [...graphs, ...heaps], TODAY).byTopic).toEqual([{ topic: "Graphs", recall: 1, reviews: 1 }]);
  });
});
