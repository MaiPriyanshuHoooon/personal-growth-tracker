import { addDays } from "./dates";

export const HEATMAP_DAYS = 371;

export const levelFor = (minutes: number) => (minutes >= 120 ? 4 : minutes >= 60 ? 3 : minutes >= 30 ? 2 : minutes >= 1 ? 1 : 0);

export const heatmapDays = (today: string) => Array.from({ length: HEATMAP_DAYS }, (_, i) => addDays(today, i + 1 - HEATMAP_DAYS));
