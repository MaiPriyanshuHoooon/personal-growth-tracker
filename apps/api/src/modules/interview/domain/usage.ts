import type { AiUsage } from "@pgt/contracts";
import { addDays } from "../../planning/index.js";
import { istDayBounds, type CapLimits } from "./caps.js";

type UsageRun = { agent: string; tokensIn: number; tokensOut: number; createdAt: Date };

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const istDateOf = (instant: Date) => new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

export const usageWindowStart = (now: Date, days: number) => new Date(istDayBounds(now).start.getTime() - (days - 1) * DAY_MS);

export const summariseUsage = ({ runs, now, days, limits }: { runs: UsageRun[]; now: Date; days: number; limits: CapLimits }): AiUsage => {
  const today = istDateOf(now);
  const byDay = Array.from({ length: days }, (_, index) => ({ date: addDays(today, index - days + 1), requests: 0, tokens: 0 }));
  const dayByDate = new Map(byDay.map((day) => [day.date, day]));
  const agents = new Map<string, { agent: string; requests: number; tokens: number }>();
  for (const run of runs) {
    const tokens = run.tokensIn + run.tokensOut;
    const day = dayByDate.get(istDateOf(run.createdAt));
    if (day) {
      day.requests += 1;
      day.tokens += tokens;
    }
    const entry = agents.get(run.agent) ?? { agent: run.agent, requests: 0, tokens: 0 };
    entry.requests += 1;
    entry.tokens += tokens;
    agents.set(run.agent, entry);
  }
  const { requests, tokens } = byDay.at(-1)!;
  return { today: { requests, tokens, limits }, byDay, byAgent: [...agents.values()] };
};
