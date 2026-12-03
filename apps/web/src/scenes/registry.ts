import type { Scene } from "../lib/theme";
import type { WorldModule } from "./types";

export type World = Exclude<Scene, "calm">;

export const resolveScene: (scene: Scene, date?: Date) => World | null = (scene) => (scene === "calm" ? null : scene);

const loaders: Record<World, () => Promise<WorldModule>> = {
  autumn: () => import("./worlds/autumn"),
  ocean: () => import("./worlds/ocean"),
  aurora: () => import("./worlds/aurora"),
  sakura: () => import("./worlds/sakura"),
};

export const loaderFor: (scene: Scene, date?: Date) => (() => Promise<WorldModule>) | null = (scene) => {
  const world = resolveScene(scene);
  return world ? loaders[world] : null;
};
