import { describe, expect, it } from "vitest";
import { seasonFor, suggestedAccent } from "./season";

const seasonCases = [
  ["2026-01-15T06:00:00Z", "winter"],
  ["2028-02-29T06:00:00Z", "winter"],
  ["2026-03-15T06:00:00Z", "spring"],
  ["2026-04-10T06:00:00Z", "spring"],
  ["2026-05-20T06:00:00Z", "summer"],
  ["2026-06-15T06:00:00Z", "summer"],
  ["2026-07-15T06:00:00Z", "monsoon"],
  ["2026-08-15T06:00:00Z", "monsoon"],
  ["2026-09-15T06:00:00Z", "monsoon"],
  ["2026-10-15T06:00:00Z", "autumn"],
  ["2026-11-15T06:00:00Z", "autumn"],
  ["2026-12-15T06:00:00Z", "winter"],
  ["2026-11-30T18:29:59Z", "autumn"],
  ["2026-11-30T18:30:00Z", "winter"],
  ["2026-11-30T19:00:00Z", "winter"],
  ["2026-02-28T18:29:59Z", "winter"],
  ["2026-02-28T18:30:00Z", "spring"],
  ["2026-04-30T18:29:59Z", "spring"],
  ["2026-04-30T18:30:00Z", "summer"],
  ["2026-06-30T18:29:59Z", "summer"],
  ["2026-06-30T18:30:00Z", "monsoon"],
  ["2026-09-30T18:29:59Z", "monsoon"],
  ["2026-09-30T18:30:00Z", "autumn"],
  ["2026-12-31T18:30:00Z", "winter"],
  ["2027-01-01T00:00:00+05:30", "winter"],
  ["2026-03-01T00:00:00+05:30", "spring"],
] as const;

describe("seasonFor", () => {
  it.each(seasonCases)("%s is %s in IST", (instant, season) => {
    expect(seasonFor(new Date(instant))).toBe(season);
  });
});

const accentCases = [
  ["ocean", "azure"],
  ["calm", null],
  ["autumn", null],
  ["spring", null],
  ["aurora", null],
] as const;

describe("suggestedAccent", () => {
  it.each(accentCases)("%s suggests %s", (scene, accent) => {
    expect(suggestedAccent(scene)).toBe(accent);
  });
});
