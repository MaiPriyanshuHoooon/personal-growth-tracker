import type { Accent, Scene } from "../lib/theme";

export type Season = "winter" | "spring" | "summer" | "monsoon" | "autumn";

const istOffsetMs = 5.5 * 60 * 60 * 1000;
const seasonByMonth: Season[] = [
  "winter", "winter", "spring", "spring", "summer", "summer", "monsoon", "monsoon", "monsoon", "autumn", "autumn", "winter",
];
export const seasonFor = (date: Date): Season => seasonByMonth[new Date(date.getTime() + istOffsetMs).getUTCMonth()] ?? "winter";

export const suggestedAccent = (scene: Scene): Accent | null => (scene === "ocean" ? "azure" : null);
