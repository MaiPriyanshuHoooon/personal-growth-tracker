import type { Motion } from "../lib/theme";

export type SceneSettings = { mode: "animated" | "still"; density: number; speed: number; fps: number };

export type SceneGate = {
  reducedMotion: boolean;
  motionSetting: Motion;
  saveData: boolean;
  hardwareConcurrency?: number | undefined;
  deviceMemory?: number | undefined;
  batterySaver: boolean;
  narrowScreen?: boolean;
};

const full: SceneSettings = { mode: "animated", density: 1, speed: 1, fps: 30 };
const reduced: SceneSettings = { mode: "animated", density: 0.75, speed: 0.7, fps: 24 };
const phone: SceneSettings = { mode: "animated", density: 0.7, speed: 0.85, fps: 24 };
const still: SceneSettings = { mode: "still", density: 1, speed: 0, fps: 0 };

export const sceneMode = (gate: SceneGate): SceneSettings => {
  if (gate.reducedMotion || gate.motionSetting === "off") return still;
  const constrained = gate.saveData || gate.batterySaver || (gate.deviceMemory !== undefined && gate.deviceMemory <= 2);
  if (constrained || gate.motionSetting === "reduced") return reduced;
  if (gate.narrowScreen === true) return phone;
  if (gate.hardwareConcurrency !== undefined && gate.hardwareConcurrency <= 4) return reduced;
  return full;
};

export const particleCount = (width: number, height: number) => Math.min(160, Math.max(12, Math.round((width * height) / 10000)));
