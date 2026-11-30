import { describe, expect, it } from "vitest";
import { heatmapDays, levelFor } from "./heatmap";

describe("levelFor", () => {
  it.each([
    [0, 0],
    [-5, 0],
    [1, 1],
    [29, 1],
    [30, 2],
    [59, 2],
    [60, 3],
    [119, 3],
    [120, 4],
    [600, 4],
  ])("%i minutes -> level %i", (minutes, level) => {
    expect(levelFor(minutes)).toBe(level);
  });
});

describe("heatmapDays", () => {
  it.each([
    ["an ordinary day", "2026-11-30", "2025-11-25"],
    ["a leap year", "2028-03-01", "2027-02-25"],
    ["new year's day", "2027-01-01", "2025-12-27"],
  ])("gives 53 x 7 = 371 ascending days ending on %s", (_label, today, first) => {
    const days = heatmapDays(today);
    expect(days).toHaveLength(371);
    expect([days[0], days.at(-1)]).toEqual([first, today]);
    expect(new Set(days).size).toBe(371);
    expect([...days].sort()).toEqual(days);
  });
});
