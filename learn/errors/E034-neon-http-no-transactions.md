# E034 · No transactions support in neon-http driver

⭐ Key: **`drizzle-orm/neon-http` sends each query as its own HTTP request, so `db.transaction()` always throws. PGlite in tests supports transactions, so every test passed while four production routes would have returned 500. Use `drizzle-orm/neon-serverless` with a `Pool` (WebSocket), which supports real transactions.**

## Symptom
Caught by the M7 review before deploy, not in production. Card review, mock interview turns, coach turns and chat replies would fail with:
```text
Error: No transactions support in neon-http driver
```
Mock and coach turns would fail only after Gemini had already used the tokens, and no `agent_runs` row would be saved, so the daily caps would not count them.

## Root cause
- `getDb()` used `drizzle(neon(url))` (HTTP, one statement per request).
- Tests use `drizzle-orm/pglite`, a different driver that does support `transaction()`. The test DB and the prod DB did not behave the same.

## Fix
```ts
const pool = new Pool({ connectionString: url });
pool.on("error", (error: Error) => console.error("db pool error", error.name));
return drizzle({ client: pool, schema });
```
Node 24 has a global `WebSocket`, so no `ws` package is needed. The `error` listener stops an idle connection that drops from crashing the function.

## How to spot it next time
- If tests run on one driver and prod on another, grep for driver-specific features: `.transaction(`, `.batch(`, `LISTEN`.
- Read the driver's `session.js` for `throw new Error("No ... support")`.

## Test that guards it
`apps/api/src/db/client.test.ts` asserts that `getDb().$client` is a `Pool` and has an `error` listener.
