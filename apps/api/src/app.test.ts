import { describe, expect, it, vi } from "vitest";
import { HealthResponse } from "@pgt/contracts";
import { HTTPException } from "hono/http-exception";
import { app, createApp } from "./app";

describe("GET /healthz", () => {
  it("returns 200 with a valid health body", async () => {
    const res = await app.request("/healthz");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    const body = HealthResponse.parse(await res.json());
    expect(body).toEqual({ status: "ok" });
  });
});

describe("unknown route", () => {
  it("returns a problem+json 404 without internals", async () => {
    const res = await app.request("/nope");
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    const body = await res.json();
    expect(body).toMatchObject({ status: 404, title: expect.any(String) });
    expect(body.title.length).toBeGreaterThan(0);
    expect(body).not.toHaveProperty("stack");
  });
});

describe("security headers", () => {
  const paths = ["/healthz", "/nope"];
  const headers = [
    ["x-content-type-options", "nosniff"],
    ["referrer-policy", "strict-origin-when-cross-origin"],
    ["x-frame-options", "DENY"],
    ["cross-origin-opener-policy", "same-origin"],
    ["content-security-policy", "default-src 'none'; frame-ancestors 'none'"],
  ] as const;

  it.each(paths.flatMap((path) => headers.map(([name, value]) => [path, name, value] as const)))(
    "%s sends %s: %s",
    async (path, name, value) => {
      const res = await app.request(path);
      expect(res.headers.get(name)).toBe(value);
    },
  );

  it.each(paths)("%s does not send x-powered-by", async (path) => {
    const res = await app.request(path);
    expect(res.headers.has("x-powered-by")).toBe(false);
  });
});

describe("error handling", () => {
  const failing = createApp();
  failing.get("/http-401", () => {
    throw new HTTPException(401);
  });
  failing.get("/boom", () => {
    throw new Error("secret");
  });

  it.each([
    ["/http-401", 401],
    ["/boom", 500],
  ])("%s returns problem+json %i without leaking internals", async (path, status) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await failing.request(path);
    const text = await res.text();
    expect(res.status).toBe(status);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(JSON.parse(text)).toMatchObject({ status });
    expect(text).not.toContain("secret");
    expect(text).not.toContain("stack");
    expect(log).toHaveBeenCalledTimes(status === 500 ? 1 : 0);
    log.mockRestore();
  });
});
