import { addDays } from "../../planning/index.js";

export const STEPS = [1, 3, 7, 21, 45];

const LAST_STEP = STEPS.length - 1;
const SUNDAY_SNAPPED_INTERVALS = [3, 7];
const DAYS_IN_WEEK = 7;

type Pool = "active" | "monthly";
type Grade = "pass" | "miss";
type CardState = { step: number; dueOn: string; pool: Pool };
type Schedule = CardState;

export type Scheduler = {
  next: (card: CardState, grade: Grade, reviewedOn: string) => Schedule;
};

export const sundayOnOrAfter = (date: string) => {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, (DAYS_IN_WEEK - weekday) % DAYS_IN_WEEK);
};

export const firstSundayOfNextMonth = (date: string) => {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const firstOfNextMonth = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  return sundayOnOrAfter(firstOfNextMonth);
};

export const scheduleNew = (createdOn: string): Schedule => ({ step: 0, dueOn: addDays(createdOn, 1), pool: "active" });

export const fixedIntervalScheduler: Scheduler = {
  next(card, grade, reviewedOn) {
    if (grade === "miss") return scheduleNew(reviewedOn);
    if (card.pool === "monthly" || card.step >= LAST_STEP) {
      return { step: LAST_STEP, dueOn: firstSundayOfNextMonth(reviewedOn), pool: "monthly" };
    }
    const step = card.step + 1;
    const interval = STEPS[step]!;
    const rawDue = addDays(reviewedOn, interval);
    return { step, dueOn: SUNDAY_SNAPPED_INTERVALS.includes(interval) ? sundayOnOrAfter(rawDue) : rawDue, pool: "active" };
  },
};

export const resolveFromBlank = (step: number, pool: Pool) => pool === "active" && (step === 3 || step === LAST_STEP);

const seedToState = (seed: string) => {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
};

const seededRandom = (seed: string) => {
  let state = seedToState(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};

export const pickCumulative = <T extends { topic: string }>(cards: T[], seed: string, limit = 5): T[] => {
  const random = seededRandom(seed);
  const shuffled = [...cards];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  const seenTopics = new Set<string>();
  const picked: T[] = [];
  for (const card of shuffled) {
    if (picked.length === limit) break;
    if (seenTopics.has(card.topic)) continue;
    seenTopics.add(card.topic);
    picked.push(card);
  }
  return picked;
};
