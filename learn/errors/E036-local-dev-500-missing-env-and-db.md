# E036 · Local dev: every /api call returns 500 (missing env + no DB)

⭐ Key: **The dev API started with no `DATABASE_URL`, `BETTER_AUTH_SECRET` or `ALLOWED_EMAILS`, so building the services threw on every request. The safe logger prints only `err.name` + a pg code, so the log said nothing useful. `server.ts` now loads a gitignored `apps/api/.env.development.local` and, when there's no `DATABASE_URL`, uses a persisted PGlite in `apps/api/.data/pglite`, creating the folder first.**

## Symptom
`npm run dev`: the app loaded, but every `/api/*` call failed, and the browser console showed 7 errors (one per request on page load). Each one was `500 Internal Server Error`, and for each, the API terminal printed only:
```text
Error undefined
```

## Root cause
- `createApp()` calls `getDb()`, which throws `DATABASE_URL is not set` with no env. Better Auth setup also throws `BETTER_AUTH_SECRET and BETTER_AUTH_URL are required`, and without `ALLOWED_EMAILS` nobody can sign up.
- `onError` logs `console.error(err.name, pgErrorCode(err))` on purpose, so user data and secrets never reach the logs (fix 45fceaf). A plain `Error` has no pg code, so the log said `Error undefined`.
- Second bug while fixing it: `new PGlite("apps/api/.data/pglite")` threw `ENOENT` on a fresh clone, because the folder is gitignored and didn't exist yet.

## Fix
Before (sketch): the server built the app from whatever was in the shell env.
```ts
const app = createApp();
serve({ fetch: app.fetch, port: API_PORT, hostname: HOST });
```
After ([apps/api/src/server.ts](../../apps/api/src/server.ts)):
```ts
const localEnv = fileURLToPath(new URL("../.env.development.local", import.meta.url));
if (existsSync(localEnv)) process.loadEnvFile(localEnv);
const { createApp } = await import("./app.js");
const localDir = fileURLToPath(new URL("../.data/pglite", import.meta.url));
if (!process.env.DATABASE_URL) mkdirSync(localDir, { recursive: true });
const localDb = process.env.DATABASE_URL ? undefined : await createTestDb(localDir);
const app = createApp(localDb ? { db: localDb } : {});
```
- The env file loads **before** the dynamic `import("./app.js")`, because modules that read `process.env` at import time would otherwise see nothing.
- `createTestDb(dataDir)` runs the real Drizzle migrations, so local dev and tests use the same schema. Data survives restarts, and no Neon hours are spent.
- `.gitignore` covers `.env.*` and `apps/api/.data/`. The startup log says which DB is in use, never the values.

## How to spot it next time
- Every route returning 500, including `get-session`, means the app failed at setup, not in one handler. Check the env first.
- `Error undefined` from our logger means a non-Postgres error. Temporarily log `err.message` **locally only**, then remove it. Never print secret values, and print only whether a variable is set: `console.log(Boolean(process.env.BETTER_AUTH_SECRET))`.
- `ENOENT` from PGlite means the data folder is missing. Use `mkdirSync(dir, { recursive: true })`.

## Test that guards it
[apps/api/src/db/test-db.test.ts](../../apps/api/src/db/test-db.test.ts): `createTestDb(dir)` keeps rows across a close-and-reopen, so the local dev DB persists. It uses `mkdtempSync`, so the missing-folder `mkdirSync` path in `server.ts` itself isn't covered by a test.

## Self-quiz
1. Why must `process.loadEnvFile` run before `import("./app.js")` instead of being a static import at the top?
2. Why not just change the logger back to `console.error(err)`?

<details><summary>Answers</summary>

1. Static imports are hoisted and run before any code in the file. If `app.js` (or contracts) reads env at import time, it would see an empty env. The dynamic import runs after the file is loaded.
2. A full error can carry SQL parameters, request bodies or tokens into the logs. Keep the safe logger, and debug locally by checking `Boolean(...)` on each variable, not by printing values.
</details>
