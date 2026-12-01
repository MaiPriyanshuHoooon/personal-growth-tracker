export type CapLimits = { requests: number; tokens: number };

type CappedRun = { tokensIn: number; tokensOut: number; status: "ok" | "error" };

type CapDecision = { allowed: true } | { allowed: false; reason: "requests" | "tokens" };

export const DEFAULT_LIMITS: CapLimits = { requests: 40, tokens: 200000 };

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const checkCaps = ({ runs, limits }: { runs: CappedRun[]; limits: CapLimits }): CapDecision => {
  if (runs.filter((run) => run.status === "ok").length >= limits.requests) return { allowed: false, reason: "requests" };
  const tokens = runs.filter((run) => run.status === "ok").reduce((sum, run) => sum + run.tokensIn + run.tokensOut, 0);
  if (tokens >= limits.tokens) return { allowed: false, reason: "tokens" };
  return { allowed: true };
};

export const istDayBounds = (now: Date) => {
  const startMs = Math.floor((now.getTime() + IST_OFFSET_MS) / DAY_MS) * DAY_MS - IST_OFFSET_MS;
  return { start: new Date(startMs), end: new Date(startMs + DAY_MS) };
};

const numberOr = (raw: string | undefined, fallback: number) => (raw !== undefined && /^\d+$/.test(raw) ? Number(raw) : fallback);

export const limitsFromEnv = (env: Record<string, string | undefined>): CapLimits => ({
  requests: numberOr(env.AI_DAILY_REQUESTS, DEFAULT_LIMITS.requests),
  tokens: numberOr(env.AI_DAILY_TOKENS, DEFAULT_LIMITS.tokens),
});
