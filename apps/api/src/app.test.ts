import { describe, expect, it } from "vitest";
import { HealthResponse } from "@pgt/contracts";
import { app } from "./app";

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
