import type { World } from "./registry";

export type SceneRenderer = {
  start: () => void;
  stop: () => void;
  renderFrame: (seconds: number) => void;
  dispose: () => void;
};

export type RenderOptions = { scene: World; density: number; speed: number; fps: number };

export type WorldModule = { fragmentSource: string; photo?: string };
