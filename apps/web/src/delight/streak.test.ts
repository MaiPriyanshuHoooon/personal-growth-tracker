import { describe, expect, it } from "vitest";
import { currentStreak } from "./streak";
import { addDays } from "../lib/dates";

const TODAY = "2026-11-30";
const day = (offset: number, active = true) => ({ date: addDays(TODAY, offset), active });

describe("currentStreak", () => {
  it.each([
    ["no days", [], 0],
    ["only today active", [day(0)], 1],
    ["only yesterday active", [day(-1)], 1],
    ["today inactive, yesterday active", [day(0, false), day(-1)], 1],
    ["today and the two days before", [day(-2), day(-1), day(0)], 3],
    ["yesterday back three days, today not yet", [day(-3), day(-2), day(-1)], 3],
    ["gap two days ago stops the count", [day(0), day(-1), day(-2, false), day(-3)], 2],
    ["missing day stops the count", [day(0), day(-1), day(-3), day(-4)], 2],
    ["today and yesterday both inactive", [day(0, false), day(-1, false), day(-2), day(-3)], 0],
    ["yesterday missing, today active", [day(0), day(-2), day(-3)], 1],
    ["unsorted input", [day(-1), day(-3), day(0), day(-2)], 4],
    ["future days are ignored", [day(1), day(2), day(0)], 1],
    ["all inactive", [day(0, false), day(-1, false)], 0],
  ])("%s -> %i", (_label, days, expected) => {
    expect(currentStreak(days, TODAY)).toBe(expected);
  });

  it("counts a long unbroken run", () => {
    const days = Array.from({ length: 60 }, (_, i) => day(-i));
    expect(currentStreak(days, TODAY)).toBe(60);
  });
});
