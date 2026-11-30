const DAY_MS = 86_400_000;

const toMs = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`);

export const addDays = (isoDate: string, days: number) => new Date(toMs(isoDate) + days * DAY_MS).toISOString().slice(0, 10);

export const diffDays = (later: string, earlier: string) => Math.round((toMs(later) - toMs(earlier)) / DAY_MS);

export const mondayIndex = (isoDate: string) => (new Date(toMs(isoDate)).getUTCDay() + 6) % 7;

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
