import { addDays } from "../../planning/index.js";
import { diffDays } from "./dates.js";

export const GOAL_DATE = "2027-07-25";

const WINDOW_DAYS = 14;
const SMOOTHING = 2 / (WINDOW_DAYS + 1);

type ForecastInput = {
  remainingMin: number;
  history: { date: string; plannedDoneMin: number }[];
  today: string;
  restDays: string[];
};

const percentile = (values: number[], fraction: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  const position = fraction * (sorted.length - 1);
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (position - lower);
};

const ewma = (values: number[]) => values.reduce((pace, value, i) => (i === 0 ? value : SMOOTHING * value + (1 - SMOOTHING) * pace), 0);

const recentAvailableDays = (history: ForecastInput["history"], today: string, rest: Set<string>) => {
  const minutesOn = new Map(history.map((day) => [day.date, day.plannedDoneMin]));
  const firstDate = history.map((day) => day.date).sort()[0];
  const values: number[] = [];
  if (!firstDate) return values;
  for (let date = addDays(today, -1); date >= firstDate && values.length < WINDOW_DAYS; date = addDays(date, -1)) {
    if (!rest.has(date)) values.unshift(minutesOn.get(date) ?? 0);
  }
  return values;
};

export const forecast = ({ remainingMin, history, today, restDays }: ForecastInput) => {
  const rest = new Set(restDays);
  const daily = recentAvailableDays(history, today, rest);
  const pace = ewma(daily);

  const finishAt = (minutesPerDay: number) => {
    if (minutesPerDay <= 0) return null;
    let daysLeft = Math.ceil(remainingMin / minutesPerDay);
    let date = today;
    while (daysLeft > 0) {
      date = addDays(date, 1);
      if (!rest.has(date)) daysLeft -= 1;
    }
    return date;
  };

  if (pace <= 0) return { pace: 0, finish: null, early: null, late: null, goal: GOAL_DATE, daysAhead: null };
  const finish = finishAt(pace);
  return {
    pace,
    finish,
    early: finishAt(percentile(daily, 0.75)),
    late: finishAt(percentile(daily, 0.25)),
    goal: GOAL_DATE,
    daysAhead: diffDays(GOAL_DATE, finish!),
  };
};
