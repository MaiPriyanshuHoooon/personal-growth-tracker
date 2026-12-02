import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import * as schema from "./schema.js";

const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

const migrated = async (client: PGlite) => {
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return db;
};

let template: Promise<File | Blob> | undefined;
const open: PGlite[] = [];

export const closeTestDbs = async () => {
  await Promise.all(open.splice(0).filter((client) => !client.closed).map((client) => client.close()));
};

const migratedTemplate = async () => {
  const db = await migrated(new PGlite());
  const dump = await db.$client.dumpDataDir("none");
  await db.$client.close();
  return dump;
};

export const createTestDb = async (dataDir?: string) => {
  if (dataDir) return migrated(new PGlite(dataDir));
  template ??= migratedTemplate();
  const client = new PGlite({ loadDataDir: await template });
  open.push(client);
  return drizzle(client, { schema });
};
