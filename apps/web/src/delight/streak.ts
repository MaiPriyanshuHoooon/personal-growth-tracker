import { addDays } from "../lib/dates";

export const currentStreak = (days: { date: string; active: boolean }[], today: string) => {
  const active = new Set(days.filter((day) => day.active).map((day) => day.date));
  let cursor = active.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (active.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
};
