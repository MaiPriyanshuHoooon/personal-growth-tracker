import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { closeTestDbs, createTestDb } from "./test-db.js";

const dirs: string[] = [];

afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe("createTestDb with a data directory", () => {
  it("keeps rows across restarts so local dev data survives", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pgt-local-"));
    dirs.push(dir);
    const first = await createTestDb(dir);
    await first.execute(sql`insert into users (id, name, email, email_verified, created_at, updated_at) values ('u1', 'Local', 'local@example.com', false, now(), now())`);
    await first.$client.close();
    const second = await createTestDb(dir);
    const rows = await second.execute(sql`select email from users`);
    expect(rows.rows).toEqual([{ email: "local@example.com" }]);
    await second.$client.close();
  });
});

describe("createTestDb without a data directory", () => {
  it("gives every call its own migrated database cloned from one template", async () => {
    const first = await createTestDb();
    const second = await createTestDb();
    await first.execute(sql`insert into users (id, name, email, email_verified, created_at, updated_at) values ('u1', 'One', 'one@example.com', false, now(), now())`);
    expect((await first.execute(sql`select email from users`)).rows).toEqual([{ email: "one@example.com" }]);
    expect((await second.execute(sql`select email from users`)).rows).toEqual([]);
    const started = performance.now();
    const third = await createTestDb();
    expect(performance.now() - started).toBeLessThan(700);
    await Promise.all([first, second, third].map((db) => db.$client.close()));
  });
});

describe("closeTestDbs", () => {
  it("closes every database created since the last call so test workers do not pile up memory", async () => {
    const first = await createTestDb();
    const second = await createTestDb();
    await closeTestDbs();
    expect([first.$client.closed, second.$client.closed]).toEqual([true, true]);
    await closeTestDbs();
  });
});
