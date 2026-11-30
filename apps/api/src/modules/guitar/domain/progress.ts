type TempoEntry = { bpm: number; clean: boolean; loggedOn: string };

const STEP_BPM = 5;
const MIN_BPM = 20;
const STREAK_LENGTH = 3;
const DAY_MS = 86_400_000;

export const bestCleanBpm = (logs: TempoEntry[]) => {
  const cleanBpms = logs.filter((log) => log.clean).map((log) => log.bpm);
  return cleanBpms.length === 0 ? null : Math.max(...cleanBpms);
};

export const nextTargetBpm = (logs: TempoEntry[], target: number) => {
  const last = logs.at(-1);
  if (!last) return null;
  if (!last.clean) {
    const lastClean = logs.findLast((log) => log.clean);
    return Math.max(MIN_BPM, (lastClean ?? last).bpm - STEP_BPM);
  }
  const streak = logs.slice(-STREAK_LENGTH);
  const steady = streak.length === STREAK_LENGTH && streak.every((log) => log.clean && log.bpm === last.bpm);
  return steady ? Math.min(target, last.bpm + STEP_BPM) : last.bpm;
};

export const bpmFlat = (logs: TempoEntry[], today: string, days = 14) => {
  const windowStart = new Date(Date.parse(today) - (days - 1) * DAY_MS).toISOString().slice(0, 10);
  const before = bestCleanBpm(logs.filter((log) => log.loggedOn < windowStart));
  if (before === null) return false;
  const inside = bestCleanBpm(logs.filter((log) => log.loggedOn >= windowStart));
  return inside === null || inside <= before;
};
