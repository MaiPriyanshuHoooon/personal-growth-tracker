const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 330 * 60 * 1000;

export const diffDays = (later: string, earlier: string) => Math.round((Date.parse(later) - Date.parse(earlier)) / DAY_MS);

export const istDateOf = (instant: Date) => new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
