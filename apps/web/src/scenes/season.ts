import type { Accent, Scene } from "../lib/theme";

export type Season = "winter" | "spring" | "summer" | "monsoon" | "autumn";

const istOffsetMs = 5.5 * 60 * 60 * 1000;
const seasonByMonth: Season[] = [
  "winter", "winter", "spring", "spring", "summer", "summer", "monsoon", "monsoon", "monsoon", "autumn", "autumn", "winter",
];
const seasonAccent: Record<Season, Accent> = {
  winter: "azure",
  spring: "spruce",
  summer: "ember",
  monsoon: "violet",
  autumn: "crimson",
};

export const seasonFor = (date: Date): Season => seasonByMonth[new Date(date.getTime() + istOffsetMs).getUTCMonth()] ?? "winter";

export const suggestedAccent = (scene: Scene | "seasons", date: Date): Accent | null => {
  if (scene === "seasons") return seasonAccent[seasonFor(date)];
  if (scene === "cosmos") return "violet";
  if (scene === "ocean") return "azure";
  return null;
};
