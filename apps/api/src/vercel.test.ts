import { describe, expect, it, vi } from "vitest";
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
  it.each([
    ["no authorization", undefined, 401],
    ["wrong secret", "Bearer nope", 401],
    ["correct secret", "Bearer s3cret", 200],
  ])("%s returns %i", async (_name, authorization, status) => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const res = await vercelApp.request("/api/cron/daily", { headers: authorization ? { authorization } : {} });
    expect(res.status).toBe(status);
    if (status === 401) expect(res.headers.get("content-type")).toContain("application/problem+json");
    else expect(await res.json()).toEqual({ ran: [] });
    vi.unstubAllEnvs();
  });

  it("returns 401 when CRON_SECRET is unset even with 'Bearer undefined'", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const res = await vercelApp.request("/api/cron/daily", { headers: { authorization: "Bearer undefined" } });
    expect(res.status).toBe(401);
    vi.unstubAllEnvs();
  });
});
