import { describe, expect, it } from "vitest";
import { bestCleanBpm, bpmFlat, nextTargetBpm } from "./progress";

type Log = { bpm: number; clean: boolean; loggedOn: string };

const clean = (bpm: number, loggedOn = "2026-11-30"): Log => ({ bpm, clean: true, loggedOn });
const sloppy = (bpm: number, loggedOn = "2026-11-30"): Log => ({ bpm, clean: false, loggedOn });

describe("bestCleanBpm", () => {
  it.each<[string, Log[], number | null]>([
    ["no logs", [], null],
    ["only unclean logs", [sloppy(90), sloppy(100)], null],
    ["one clean log", [clean(80)], 80],
    ["highest clean wins", [clean(80), clean(95), clean(90)], 95],
    ["a faster unclean log is ignored", [clean(80), sloppy(140)], 80],
    ["order does not matter", [clean(100), clean(60)], 100],
  ])("%s -> %s", (_label, logs, expected) => {
    expect(bestCleanBpm(logs)).toBe(expected);
  });
});

describe("nextTargetBpm", () => {
  it.each<[string, Log[], number, number | null]>([
    ["no logs", [], 120, null],
    ["three clean at the same bpm steps up by 5", [clean(80), clean(80), clean(80)], 120, 85],
    ["only the last three count", [sloppy(70), clean(80), clean(80), clean(80)], 120, 85],
    ["step up is capped at the target", [clean(118), clean(118), clean(118)], 120, 120],
    ["at the target stays at the target", [clean(120), clean(120), clean(120)], 120, 120],
    ["three clean at different bpm keeps the last bpm", [clean(75), clean(80), clean(80)], 120, 80],
    ["two clean at the same bpm keeps the last bpm", [clean(80), clean(80)], 120, 80],
    ["one clean log keeps its bpm", [clean(80)], 120, 80],
    ["last unclean drops to the last clean minus 5", [clean(80), clean(85), sloppy(90)], 120, 80],
    ["last unclean uses the most recent clean, not the best", [clean(100), clean(85), sloppy(90)], 120, 80],
    ["last unclean never goes below 20", [clean(22), sloppy(30)], 120, 20],
    ["last unclean with no clean log drops the last bpm by 5", [sloppy(90)], 120, 85],
    ["last unclean with no clean log never goes below 20", [sloppy(20)], 120, 20],
    ["clean after an unclean keeps the last bpm", [sloppy(90), clean(85)], 120, 85],
    ["three clean after an unclean at the same bpm steps up", [sloppy(90), clean(85), clean(85), clean(85)], 120, 90],
  ])("%s -> %s", (_label, logs, target, expected) => {
    expect(nextTargetBpm(logs, target)).toBe(expected);
  });
});

describe("bpmFlat", () => {
  const TODAY = "2026-11-30";

  it.each<[string, Log[], boolean]>([
    ["no logs", [], false],
    ["all logs inside the window", [clean(80, "2026-11-20"), clean(90, "2026-11-29")], false],
    ["rose inside the window", [clean(80, "2026-11-01"), clean(85, "2026-11-25")], false],
    ["rose on the first day of the window", [clean(80, "2026-11-01"), clean(85, "2026-11-17")], false],
    ["rose the day before the window", [clean(80, "2026-11-01"), clean(85, "2026-11-16")], true],
    ["same best inside the window", [clean(80, "2026-11-01"), clean(80, "2026-11-28")], true],
    ["lower inside the window", [clean(80, "2026-11-01"), clean(75, "2026-11-28")], true],
    ["only unclean logs inside the window", [clean(80, "2026-11-01"), sloppy(120, "2026-11-28")], true],
    ["no logs inside the window", [clean(80, "2026-11-01")], true],
    ["rose today", [clean(80, "2026-11-01"), clean(85, TODAY)], false],
  ])("%s -> %s", (_label, logs, expected) => {
    expect(bpmFlat(logs, TODAY)).toBe(expected);
  });

  it.each<[number, string, boolean]>([
    [7, "2026-11-24", false],
    [7, "2026-11-23", true],
    [30, "2026-11-01", false],
  ])("with a %s-day window a rise on %s -> flat %s", (days, risenOn, expected) => {
    expect(bpmFlat([clean(80, "2026-10-01"), clean(90, risenOn)], TODAY, days)).toBe(expected);
  });
});
