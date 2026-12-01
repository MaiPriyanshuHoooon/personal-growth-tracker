import { describe, expect, it } from "vitest";
import { API_READ_PATTERN, strategyFor } from "./sw-routes";

const TASK_ID = "44444444-4444-4444-8444-444444444444";
const TRACK_ID = "11111111-1111-4111-8111-111111111111";

describe("strategyFor", () => {
  it.each([
    ["/assets/index-abc123.js", "GET", "cache-first"],
    ["/assets/index-abc123.css", "GET", "cache-first"],
    ["/", "GET", "navigation"],
    ["/learn", "GET", "navigation"],
    ["/guitar/tuner", "GET", "navigation"],
    ["/api/today", "GET", "network-first"],
    ["/api/today?date=2026-12-01", "GET", "network-first"],
    ["/api/tasks?from=2026-11-30&to=2026-12-06", "GET", "network-first"],
    ["/api/plan", "GET", "network-first"],
    ["/api/revision/due?date=2026-11-30", "GET", "network-first"],
    ["/api/tracks", "GET", "network-first"],
    ["/api/insights/summary?date=2026-11-30", "GET", "network-first"],
    ["/api/auth/get-session", "GET", "network-only"],
    ["/api/auth/sign-out", "POST", "network-only"],
    ["/api/chat", "GET", "network-only"],
    ["/api/chat/conversations", "GET", "network-only"],
    [`/api/tasks/${TASK_ID}/complete`, "POST", "network-only"],
    [`/api/tracks/${TRACK_ID}`, "PATCH", "network-only"],
    [`/api/tracks/${TRACK_ID}`, "DELETE", "network-only"],
    ["/api/today", "POST", "network-only"],
    ["/api/todayx", "GET", "network-only"],
    [`/api/tracks/${TRACK_ID}/metrics`, "GET", "network-only"],
    ["/api/insights/charts", "GET", "network-only"],
    ["/api/interviews", "GET", "network-only"],
    ["/assets/index-abc123.js", "POST", "network-only"],
    ["/learn", "POST", "network-only"],
    ["/sw.js", "GET", "network-only"],
    ["https://cdn.example.com/assets/x.js", "GET", "network-only"],
    ["https://other.example/learn", "GET", "network-only"],
    ["https://other.example/api/today", "GET", "network-only"],
  ] as const)("%s %s is %s", (path, method, strategy) => {
    expect(strategyFor(new URL(path, location.origin), method)).toBe(strategy);
  });
});

describe("API_READ_PATTERN", () => {
  it.each([
    ["/api/today", true],
    ["/api/tasks", true],
    ["/api/plan", true],
    ["/api/revision/due", true],
    ["/api/tracks", true],
    ["/api/insights/summary", true],
    ["/api/auth/get-session", false],
    ["/api/chat", false],
    ["/api/todayx", false],
    [`/api/tracks/${TRACK_ID}`, false],
    ["/today", false],
  ])("matches pathname %s: %s", (pathname, expected) => {
    expect(API_READ_PATTERN.test(pathname)).toBe(expected);
  });
});
