import { describe, expect, it } from "vitest";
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
