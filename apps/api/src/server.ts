import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";

const localEnv = fileURLToPath(new URL("../.env.development.local", import.meta.url));
if (existsSync(localEnv)) process.loadEnvFile(localEnv);

const { ApiEnv } = await import("@pgt/contracts");
const { createApp } = await import("./app.js");
const { createTestDb } = await import("./db/test-db.js");

const { API_PORT, HOST } = ApiEnv.parse(process.env);
const localDir = fileURLToPath(new URL("../.data/pglite", import.meta.url));
if (!process.env.DATABASE_URL) mkdirSync(localDir, { recursive: true });
const localDb = process.env.DATABASE_URL ? undefined : await createTestDb(localDir);
const app = createApp(localDb ? { db: localDb } : {});

serve({ fetch: app.fetch, port: API_PORT, hostname: HOST }, (info) => {
  console.log(`api listening on ${info.address}:${info.port} (${localDb ? "local PGlite in apps/api/.data" : "DATABASE_URL"})`);
});
