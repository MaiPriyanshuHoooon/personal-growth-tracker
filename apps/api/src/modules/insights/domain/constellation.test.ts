import { describe, expect, it } from "vitest";
import { constellation } from "./constellation";

type Pool = "active" | "monthly";
type CardRow = { id: string; topic: string; pool: Pool };
type LogRow = { cardId: string; grade: "pass" | "miss" };

const grades = (cardId: string, passes: number, misses: number): LogRow[] => [
  ...Array.from({ length: passes }, () => ({ cardId, grade: "pass" as const })),
  ...Array.from({ length: misses }, () => ({ cardId, grade: "miss" as const })),
];

describe("constellation", () => {
  it.each<[string, CardRow[], LogRow[], boolean]>([
    ["monthly card and recall 0.8", [{ id: "a", topic: "Graphs", pool: "monthly" }], grades("a", 4, 1), true],
    ["monthly card and recall 1", [{ id: "a", topic: "Graphs", pool: "monthly" }, { id: "b", topic: "Graphs", pool: "active" }], grades("b", 3, 0), true],
    ["monthly card and recall 0.75", [{ id: "a", topic: "Graphs", pool: "monthly" }], grades("a", 3, 1), false],
    ["no monthly card even with recall 1", [{ id: "a", topic: "Graphs", pool: "active" }], grades("a", 5, 0), false],
    ["monthly card with no reviews", [{ id: "a", topic: "Graphs", pool: "monthly" }], [], false],
  ])("%s -> mastered %s", (_label, cards, logs, mastered) => {
    const stars = constellation(cards, logs);
    expect(stars).toHaveLength(1);
    expect(stars[0]).toMatchObject({ topic: "Graphs", mastered });
  });

  it("one star per topic, sorted by topic, brightness between 0 and 1", () => {
    const cards: CardRow[] = [
      { id: "t1", topic: "Tries", pool: "active" },
      { id: "g1", topic: "Graphs", pool: "monthly" },
      { id: "g2", topic: "Graphs", pool: "active" },
      { id: "h1", topic: "Heaps", pool: "active" },
    ];
    const stars = constellation(cards, [...grades("g1", 5, 0), ...grades("h1", 1, 1)]);
    expect(stars.map((s) => s.topic)).toEqual(["Graphs", "Heaps", "Tries"]);
    for (const star of stars) {
      expect(star.brightness).toBeGreaterThanOrEqual(0);
      expect(star.brightness).toBeLessThanOrEqual(1);
    }
    const [graphs, heaps, tries] = stars;
    expect(graphs!.brightness).toBeGreaterThan(heaps!.brightness);
    expect(heaps!.brightness).toBeGreaterThan(tries!.brightness);
  });

  it("is empty with no cards", () => {
    expect(constellation([], [])).toEqual([]);
  });
});
