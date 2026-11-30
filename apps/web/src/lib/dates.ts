const DAY_MS = 86_400_000;

const toMs = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`);

export const addDays = (isoDate: string, days: number) => new Date(toMs(isoDate) + days * DAY_MS).toISOString().slice(0, 10);

export const diffDays = (later: string, earlier: string) => Math.round((toMs(later) - toMs(earlier)) / DAY_MS);

export const mondayIndex = (isoDate: string) => (new Date(toMs(isoDate)).getUTCDay() + 6) % 7;

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const dayLabel = (isoDate: string) => {
  const date = new Date(toMs(isoDate));
  return `${SHORT_DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]}`;
};
