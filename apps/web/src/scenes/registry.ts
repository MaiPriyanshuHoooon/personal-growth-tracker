import type { Scene } from "../lib/theme";
import type { WorldModule } from "./types";

export type World = Exclude<Scene, "calm" | "seasonal">;

const istOffsetMs = 5.5 * 60 * 60 * 1000;
const worldByMonth: World[] = [
  "winter", "winter", "spring", "spring", "ocean", "monsoon", "monsoon", "monsoon", "monsoon", "autumn", "autumn", "winter",
];

export const resolveScene = (scene: Scene, date: Date): World | null => {
  if (scene === "calm") return null;
  if (scene !== "seasonal") return scene;
  return worldByMonth[new Date(date.getTime() + istOffsetMs).getUTCMonth()] ?? "winter";
};

const loaders: Record<World, () => Promise<WorldModule>> = {
  winter: () => import("./worlds/winter"),
  autumn: () => import("./worlds/autumn"),
  spring: () => import("./worlds/spring"),
  monsoon: () => import("./worlds/monsoon"),
  ocean: () => import("./worlds/ocean"),
  aurora: () => import("./worlds/aurora"),
  cosmos: () => import("./worlds/cosmos"),
};

export const loaderFor = (scene: Scene, date: Date) => {
  const world = resolveScene(scene, date);
  return world ? loaders[world] : null;
};
