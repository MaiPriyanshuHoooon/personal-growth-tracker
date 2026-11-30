import type { Motion } from "../lib/theme";

export type SceneMode = "animated" | "static";

export type SceneGate = {
  reducedMotion: boolean;
  motionSetting: Motion;
  saveData: boolean;
  hardwareConcurrency?: number | undefined;
  deviceMemory?: number | undefined;
  batterySaver: boolean;
};

export const sceneMode = (gate: SceneGate): SceneMode =>
  gate.reducedMotion ||
  gate.motionSetting !== "full" ||
  gate.saveData ||
  gate.batterySaver ||
  (gate.hardwareConcurrency !== undefined && gate.hardwareConcurrency <= 4) ||
  (gate.deviceMemory !== undefined && gate.deviceMemory <= 2)
    ? "static"
    : "animated";

export const particleCount = (width: number, height: number) => Math.min(160, Math.max(12, Math.round((width * height) / 10000)));
