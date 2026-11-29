# 025 PGlite: real Postgres in WASM for tests

⭐ Key: **PGlite is actual Postgres compiled to WebAssembly, running in-process with no server. Each test gets a fresh in-memory DB in milliseconds, for ₹0 and zero Neon CU-hours.**

## What it is
- **PGlite** (`@electric-sql/pglite`): the Postgres engine as a WASM module. `new PGlite()` with no path = in-memory DB that vanishes when the test ends.
- Same SQL dialect, types, constraints and `gen_random_uuid()` as Neon, because it is the same Postgres code.
- Drizzle has a native driver for it: `drizzle(new PGlite(), { schema })`.

## Why we use it here
- **Not mocks**: a mocked `db.select()` only proves we called the mock. Tenant isolation, `ON DELETE cascade`, `UNIQUE(email)` and FK checks live in Postgres, so only a real DB can test them.
- **Not live Neon**: Free plan has 100 CU-hours/month. Hundreds of test runs a day would keep compute awake and eat that quota, need the network, and share state between runs.
- **Not Docker Postgres**: no daemon, no container start, works the same in CI and on the laptop with just `npm test`.

## Diagram
```mermaid
flowchart LR
  BE[beforeEach] --> C[createTestDb]
  C --> P[new PGlite<br/>in-memory WASM Postgres]
  C --> M[migrate drizzle/*.sql]
  M --> SEED[insert Alice + Bob users]
  SEED --> T[test: tracks service calls]
  T --> GONE[DB dropped with the test<br/>no cleanup, no shared state]
  X[Neon] -.not touched.-> T
```

## Where it lives in this repo
- [`apps/api/src/db/test-db.ts`](../apps/api/src/db/test-db.ts): `createTestDb()` = new PGlite + run migrations from `../../drizzle`
- [`apps/api/src/modules/tracks/tracks.test.ts`](../apps/api/src/modules/tracks/tracks.test.ts): fresh DB in `beforeEach`, seeds two users, runs table-driven cases

## Gotcha
- PGlite is single-connection. It can't test pooling, concurrency races or `neon-http` specifics (no interactive transactions over HTTP). Those need a Neon branch test later.
- Migration path uses `fileURLToPath(new URL("../../drizzle", import.meta.url))`, so it works from any cwd. A plain relative string breaks when Vitest runs from the repo root.

## Self-quiz
1. Which bug would a mocked DB miss but PGlite catch?
2. Why is a fresh DB per test better than truncating tables?

<details><summary>Answers</summary>

1. A query that forgets `eq(tracks.userId, userId)`: a mock returns whatever you told it to, while PGlite returns Alice's real row to Bob and the isolation test fails.
2. No leftover rows or sequences between tests, no order dependence, and no cleanup code to forget. In memory it costs only milliseconds.
</details>
