import { afterEach, beforeAll } from "vitest";
import { closeTestDbs, createTestDb } from "./src/db/test-db.js";

beforeAll(async () => {
  await createTestDb();
  await closeTestDbs();
}, 60_000);

afterEach(closeTestDbs);
