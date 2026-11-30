import { Pool } from "@neondatabase/serverless";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("getDb", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses a Pool driver so db.transaction works in production", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@example.neon.tech/db");
    const { getDb } = await import("./client.js");
    const db = getDb();
    expect(db.$client).toBeInstanceOf(Pool);
    expect(db.$client.listenerCount("error")).toBeGreaterThan(0);
    await db.$client.end();
  });

  it("throws without DATABASE_URL", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const { getDb } = await import("./client.js");
    expect(() => getDb()).toThrow("DATABASE_URL is not set");
  });
});
