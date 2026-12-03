import { describe, expect, it } from "vitest";
import { particleCount, sceneMode } from "./gating";

const capable = {
  reducedMotion: false,
  motionSetting: "full",
  saveData: false,
  hardwareConcurrency: 8,
  deviceMemory: 8,
  batterySaver: false,
  narrowScreen: false,
} as const;

const full = { mode: "animated", density: 1, speed: 1, fps: 30 } as const;
const reduced = { mode: "animated", density: 0.75, speed: 0.7, fps: 24 } as const;
const phone = { mode: "animated", density: 0.7, speed: 0.85, fps: 24 } as const;
const still = { mode: "still", density: 1, speed: 0, fps: 0 } as const;

const modeCases = [
  ["a capable device with full motion", full, {}],
  ["unknown cores and memory", full, { hardwareConcurrency: undefined, deviceMemory: undefined }],
  ["5 cores and 3 GB", full, { hardwareConcurrency: 5, deviceMemory: 3 }],
  ["motion setting reduced", reduced, { motionSetting: "reduced" }],
  ["motion setting reduced on an unknown device", reduced, { motionSetting: "reduced", hardwareConcurrency: undefined, deviceMemory: undefined }],
  ["4 cores", reduced, { hardwareConcurrency: 4 }],
  ["2 cores", reduced, { hardwareConcurrency: 2 }],
  ["4 cores with motion setting reduced", reduced, { hardwareConcurrency: 4, motionSetting: "reduced" }],
  ["3 GB memory", full, { deviceMemory: 3 }],
  ["motion setting off", still, { motionSetting: "off" }],
  ["prefers-reduced-motion", still, { reducedMotion: true }],
  ["prefers-reduced-motion with motion setting full", still, { reducedMotion: true, motionSetting: "full" }],
  ["save-data", reduced, { saveData: true }],
  ["save-data with motion setting reduced", reduced, { saveData: true, motionSetting: "reduced" }],
  ["2 GB memory", reduced, { deviceMemory: 2 }],
  ["0.5 GB memory", reduced, { deviceMemory: 0.5 }],
  ["battery saver", reduced, { batterySaver: true }],
  ["battery saver on a narrow phone", reduced, { batterySaver: true, narrowScreen: true }],
  ["a narrow phone screen", phone, { narrowScreen: true }],
  ["a narrow phone screen with unknown cores", phone, { narrowScreen: true, hardwareConcurrency: undefined, deviceMemory: undefined }],
  ["a narrow phone screen with 4 cores", phone, { narrowScreen: true, hardwareConcurrency: 4 }],
  ["a narrow screen with motion setting reduced", reduced, { narrowScreen: true, motionSetting: "reduced" }],
  ["a narrow screen with prefers-reduced-motion", still, { narrowScreen: true, reducedMotion: true }],
  ["4 cores and 2 GB memory", reduced, { hardwareConcurrency: 4, deviceMemory: 2 }],
  ["several conditions at once", still, { reducedMotion: true, saveData: true, hardwareConcurrency: 2 }],
] as const;

describe("sceneMode", () => {
  it.each(modeCases)("%s gives %j", (_name, settings, overrides) => {
    expect(sceneMode({ ...capable, ...overrides })).toEqual(settings);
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
