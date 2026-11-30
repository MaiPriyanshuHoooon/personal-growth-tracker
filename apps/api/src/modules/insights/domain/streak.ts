import { addDays } from "../../planning/index.js";

const MAX_FREEZES = 2;
const ACTIVE_DAYS_PER_FREEZE = 7;

export type DayState = "active" | "rest" | "frozen" | "missed";

type StreakInput = {
  days: { date: string; minutes: number }[];
  restDays: string[];
  today: string;
  thresholdMin?: number;
};

export const streak = ({ days, restDays, today, thresholdMin = 30 }: StreakInput) => {
  const rest = new Set(restDays);
  const minutesOn = new Map(days.map((day) => [day.date, day.minutes]));
  const isActive = (date: string) => (minutesOn.get(date) ?? 0) >= thresholdMin;
  const firstDate = [...days.map((day) => day.date), ...restDays].sort()[0];
  const states: { date: string; state: DayState }[] = [];
  let freezes = 0;
  let activeDays = 0;
  let run = 0;
  let longest = 0;

  for (let date = firstDate ?? today; date < today; date = addDays(date, 1)) {
    let state: DayState;
    if (isActive(date)) {
      state = "active";
      activeDays += 1;
      if (activeDays % ACTIVE_DAYS_PER_FREEZE === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
    } else if (rest.has(date)) {
      state = "rest";
    } else if (freezes > 0) {
      freezes -= 1;
      state = "frozen";
    } else {
      state = "missed";
    }
    states.push({ date, state });
    run = state === "missed" ? 0 : run + 1;
    longest = Math.max(longest, run);
  }

  const activeToday = isActive(today);
  if (activeToday) states.push({ date: today, state: "active" });
  const current = run + (activeToday ? 1 : 0);
  return { current, longest: Math.max(longest, current), freezes, atRisk: !activeToday, states };
};
