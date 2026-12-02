import { describe, expect, it } from "vitest";
import { sceneNames } from "../lib/theme";
import { loaderFor, resolveScene } from "./registry";

const someDay = new Date("2026-12-02T06:00:00Z");
const fixed = ["winter", "autumn", "spring", "monsoon", "ocean", "aurora", "cosmos"] as const;

const seasonalCases = [
  ["2026-12-02T06:00:00Z", "winter"],
  ["2026-01-15T06:00:00Z", "winter"],
  ["2028-02-29T06:00:00Z", "winter"],
  ["2026-02-28T18:29:59Z", "winter"],
  ["2026-02-28T18:30:00Z", "spring"],
  ["2026-03-15T06:00:00Z", "spring"],
  ["2026-04-30T18:29:59Z", "spring"],
  ["2026-05-31T18:30:00Z", "monsoon"],
  ["2026-06-15T06:00:00Z", "monsoon"],
  ["2026-07-15T06:00:00Z", "monsoon"],
  ["2026-09-30T18:29:59Z", "monsoon"],
  ["2026-09-30T18:30:00Z", "autumn"],
  ["2026-10-15T06:00:00Z", "autumn"],
  ["2026-11-30T18:29:59Z", "autumn"],
  ["2026-11-30T18:30:00Z", "winter"],
  ["2027-01-01T00:00:00+05:30", "winter"],
] as const;

describe("scene registry", () => {
  it("picker order is calm, seasonal, then the seven worlds", () => {
    expect(sceneNames).toEqual(["calm", "seasonal", ...fixed]);
  });

  it.each(sceneNames.filter((scene) => scene !== "calm"))("%s has a lazy loader", (scene) => {
    expect(typeof loaderFor(scene, someDay)).toBe("function");
  });

  it("calm has no loader and resolves to nothing", () => {
    expect(loaderFor("calm", someDay)).toBeNull();
    expect(resolveScene("calm", someDay)).toBeNull();
  });

  it.each(fixed)("%s resolves to itself on any date", (scene) => {
    expect(resolveScene(scene, someDay)).toBe(scene);
    expect(resolveScene(scene, new Date("2026-07-15T06:00:00Z"))).toBe(scene);
  });

  it.each(seasonalCases)("seasonal on %s resolves to %s in IST", (instant, scene) => {
    expect(resolveScene("seasonal", new Date(instant))).toBe(scene);
  });

  it.each(seasonalCases)("seasonal on %s loads the %s chunk", (instant, scene) => {
    expect(loaderFor("seasonal", new Date(instant))).toBe(loaderFor(scene, new Date(instant)));
  });
});
