import { afterEach, describe, expect, it, vi } from "vitest";
import { HealthResponse } from "@pgt/contracts";
import { vercelApp } from "./vercel";
import { securityHeaders } from "./security-headers.fixture";

describe("vercelApp routing under /api", () => {
  it("GET /api/healthz returns 200 with a valid health body", async () => {
    const res = await vercelApp.request("/api/healthz");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(HealthResponse.parse(await res.json())).toEqual({ status: "ok" });
  });

  it("GET /api/nope returns a problem+json 404 without internals", async () => {
    const res = await vercelApp.request("/api/nope");
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    const body = await res.json();
    expect(body).toMatchObject({ status: 404, title: expect.any(String) });
    expect(body).not.toHaveProperty("stack");
  });

  it.each(["/healthz", "/nope", "/apihealthz"])("GET %s without the /api prefix returns 404", async (path) => {
    const res = await vercelApp.request(path);
    expect(res.status).toBe(404);
  });
});

describe("vercelApp security headers", () => {
  const paths = ["/api/healthz", "/api/nope"];

  it.each(paths.flatMap((path) => securityHeaders.map(([name, value]) => [path, name, value] as const)))(
    "%s sends %s: %s",
    async (path, name, value) => {
      const res = await vercelApp.request(path);
      expect(res.headers.get(name)).toBe(value);
    },
  );

  it.each(paths)("%s does not send x-powered-by", async (path) => {
    const res = await vercelApp.request(path);
    expect(res.headers.has("x-powered-by")).toBe(false);
  });
});

describe("vercelApp /api/cron/daily", () => {
  const strongSecret = "s3cret-".repeat(5);

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["unset", undefined, "Bearer undefined", 401],
    ["unset", undefined, undefined, 401],
    ["empty", "", "Bearer ", 401],
    ["empty", "", "Bearer", 401],
    ["valid", strongSecret, `Bearer ${strongSecret}`, 200],
    ["valid", strongSecret, `bearer ${strongSecret}`, 401],
    ["valid", strongSecret, `Bearer ${strongSecret.slice(0, -1)}`, 401],
    ["short", "s3cret", "Bearer s3cret", 401],
  ])("secret %s, secret value %j, header %j returns %i", async (_name, secret, authorization, status) => {
    vi.stubEnv("CRON_SECRET", secret);
    const res = await vercelApp.request("/api/cron/daily", { headers: authorization ? { authorization } : {} });
    expect(res.status).toBe(status);
    if (status === 401) expect(res.headers.get("content-type")).toContain("application/problem+json");
    else expect(await res.json()).toEqual({ ran: [] });
  });
});

describe("vercel function duration", () => {
  it("outlasts the agents client timeout so slow model turns are not cut off", async () => {
    const { AGENTS_TIMEOUT_MS } = await import("./modules/interview/agents-client");
    const { readFileSync } = await import("node:fs");
    const config = JSON.parse(readFileSync(new URL("../../../vercel.json", import.meta.url), "utf8"));
    const maxDuration = config.functions["api/index.ts"].maxDuration;
    expect(AGENTS_TIMEOUT_MS).toBeGreaterThanOrEqual(45_000);
    expect(maxDuration * 1000).toBeGreaterThan(AGENTS_TIMEOUT_MS + 5_000);
  });
});
