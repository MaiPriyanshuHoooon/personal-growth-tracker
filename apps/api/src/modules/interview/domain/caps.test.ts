import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS, checkCaps, istDayBounds, limitsFromEnv } from "./caps.js";

type Run = { tokensIn: number; tokensOut: number; status: "ok" | "error" };

const ok = (tokensIn: number, tokensOut = 0): Run => ({ tokensIn, tokensOut, status: "ok" });
const failed = (tokensIn = 0, tokensOut = 0): Run => ({ tokensIn, tokensOut, status: "error" });
const repeat = (count: number, run: Run) => Array.from({ length: count }, () => run);

const limits = { requests: 3, tokens: 1000 };

describe("checkCaps", () => {
  it.each([
    ["no runs", [], { allowed: true }],
    ["one run under both caps", [ok(100, 50)], { allowed: true }],
    ["one request below the cap", repeat(2, ok(10)), { allowed: true }],
    ["exactly at the request cap", repeat(3, ok(10)), { allowed: false, reason: "requests" }],
    ["over the request cap", repeat(4, ok(10)), { allowed: false, reason: "requests" }],
    ["one token below the cap", [ok(600, 399)], { allowed: true }],
    ["exactly at the token cap", [ok(600, 400)], { allowed: false, reason: "tokens" }],
    ["over the token cap across runs", [ok(500, 100), ok(300, 200)], { allowed: false, reason: "tokens" }],
    ["tokens in and out both count", [ok(0, 1000)], { allowed: false, reason: "tokens" }],
    ["error runs never count toward requests", [ok(10), failed(), failed()], { allowed: true }],
    ["only ok runs reach the request cap", [ok(10), failed(), ok(10), failed(), ok(10)], { allowed: false, reason: "requests" }],
    ["error runs never count tokens", [failed(5000, 5000)], { allowed: true }],
    ["requests reached before tokens", repeat(3, ok(400)), { allowed: false, reason: "requests" }],
  ] as [string, Run[], { allowed: boolean; reason?: string }][])("%s -> %j", (_label, runs, expected) => {
    expect(checkCaps({ runs, limits })).toEqual(expected);
  });

  it("a zero request cap blocks everything", () => {
    expect(checkCaps({ runs: [], limits: { requests: 0, tokens: 1000 } })).toEqual({ allowed: false, reason: "requests" });
  });
});

describe("istDayBounds", () => {
  it.each([
    ["UTC morning", "2026-11-30T04:00:00.000Z", "2026-11-29T18:30:00.000Z", "2026-11-30T18:30:00.000Z"],
    ["IST midnight exactly", "2026-11-30T18:30:00.000Z", "2026-11-30T18:30:00.000Z", "2026-12-01T18:30:00.000Z"],
    ["one ms before IST midnight", "2026-11-30T18:29:59.999Z", "2026-11-29T18:30:00.000Z", "2026-11-30T18:30:00.000Z"],
    ["year end in IST", "2026-12-31T19:00:00.000Z", "2026-12-31T18:30:00.000Z", "2027-01-01T18:30:00.000Z"],
  ])("%s %s -> [%s, %s)", (_label, now, start, end) => {
    const bounds = istDayBounds(new Date(now));
    expect(bounds.start.toISOString()).toBe(start);
    expect(bounds.end.toISOString()).toBe(end);
  });
});

describe("limitsFromEnv", () => {
  it("defaults to 40 requests and 200000 tokens", () => {
    expect(DEFAULT_LIMITS).toEqual({ requests: 40, tokens: 200000 });
    expect(limitsFromEnv({})).toEqual({ requests: 40, tokens: 200000 });
  });

  it.each([
    ["requests only", { AI_DAILY_REQUESTS: "5" }, { requests: 5, tokens: 200000 }],
    ["tokens only", { AI_DAILY_TOKENS: "1234" }, { requests: 40, tokens: 1234 }],
    ["both", { AI_DAILY_REQUESTS: "0", AI_DAILY_TOKENS: "10" }, { requests: 0, tokens: 10 }],
    ["empty strings", { AI_DAILY_REQUESTS: "", AI_DAILY_TOKENS: "" }, { requests: 40, tokens: 200000 }],
    ["letters", { AI_DAILY_REQUESTS: "abc", AI_DAILY_TOKENS: "abc" }, { requests: 40, tokens: 200000 }],
    ["number with a suffix", { AI_DAILY_REQUESTS: "40/day", AI_DAILY_TOKENS: "200000/day" }, { requests: 40, tokens: 200000 }],
    ["negative", { AI_DAILY_REQUESTS: "-1", AI_DAILY_TOKENS: "-1" }, { requests: 40, tokens: 200000 }],
    ["fractional", { AI_DAILY_REQUESTS: "2.5", AI_DAILY_TOKENS: "10.5" }, { requests: 40, tokens: 200000 }],
    ["infinity", { AI_DAILY_REQUESTS: "Infinity", AI_DAILY_TOKENS: "Infinity" }, { requests: 40, tokens: 200000 }],
    ["garbage requests keeps valid tokens", { AI_DAILY_REQUESTS: "abc", AI_DAILY_TOKENS: "500" }, { requests: 40, tokens: 500 }],
  ])("%s", (_label, env, expected) => {
    expect(limitsFromEnv(env)).toEqual(expected);
  });
});
