import { describe, expect, it } from "vitest";
import { particleCount, sceneMode } from "./gating";

const capable = {
  reducedMotion: false,
  motionSetting: "full",
  saveData: false,
  hardwareConcurrency: 8,
  deviceMemory: 8,
  batterySaver: false,
} as const;

const modeCases = [
  ["a capable device with full motion", "animated", {}],
  ["unknown cores and memory", "animated", { hardwareConcurrency: undefined, deviceMemory: undefined }],
  ["5 cores and 3 GB", "animated", { hardwareConcurrency: 5, deviceMemory: 3 }],
  ["prefers-reduced-motion", "static", { reducedMotion: true }],
  ["motion setting reduced", "static", { motionSetting: "reduced" }],
  ["motion setting off", "static", { motionSetting: "off" }],
  ["save-data", "static", { saveData: true }],
  ["4 cores", "static", { hardwareConcurrency: 4 }],
  ["2 cores", "static", { hardwareConcurrency: 2 }],
  ["2 GB memory", "static", { deviceMemory: 2 }],
  ["0.5 GB memory", "static", { deviceMemory: 0.5 }],
  ["battery saver", "static", { batterySaver: true }],
  ["several conditions at once", "static", { reducedMotion: true, saveData: true, hardwareConcurrency: 2 }],
] as const;

describe("sceneMode", () => {
  it.each(modeCases)("%s is %s", (_name, mode, overrides) => {
    expect(sceneMode({ ...capable, ...overrides })).toBe(mode);
  });
});

const particleCases = [
  [0, 0, 12],
  [100, 100, 12],
  [320, 375, 12],
  [390, 844, 33],
  [768, 1024, 79],
  [1440, 900, 130],
  [1600, 1000, 160],
  [1920, 1080, 160],
  [3840, 2160, 160],
] as const;

describe("particleCount", () => {
  it.each(particleCases)("%sx%s gives %s particles", (width, height, count) => {
    expect(particleCount(width, height)).toBe(count);
  });

  it("never decreases as the viewport grows", () => {
    const counts = [200, 400, 800, 1200, 1600, 2400].map((side) => particleCount(side, side));
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
  });
});
