import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createTestDb } from "./test-db.js";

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
