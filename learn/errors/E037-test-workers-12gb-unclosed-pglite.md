# E037 · Test workers grew to 12 GB: no test database was ever closed

⭐ Key: **Every API test created its own in-memory Postgres (PGlite, a WASM heap) and never closed it. Each vitest worker piled up hundreds of them and reached 4–12 GB, pushing an 8 GB Mac about 8 GB into swap. The fix: `createTestDb` remembers every database it opens, and a setup-file `afterEach` closes them.**

## Symptom
- Activity Monitor during `npm test` showed four `node` workers at 12 GB, 8.7 GB, 7.7 GB and 4.2 GB.
- About 8 GB of swap was in use, and the whole Mac slowed down.
- Under that load, the first test in a file failed with `HookTimeoutError: Hook timed out in 10000ms.` in its `beforeEach` (`createTestApp` / `createTestDb`).

## Root cause
- `createTestDb()` made `new PGlite()` and ran all 12 migrations on each call, which took 2.3–3.7 s.
- No test or fixture called `db.$client.close()`. A PGlite heap stays alive while anything references the client, so memory grew test after test.
- CPU-bound .NET builds running in parallel made the slow setup go past the 10 s hook timeout.

## Fix
- **Migrate once per worker:** `apps/api/src/db/test-db.ts` dumps the migrated template with `dumpDataDir("none")`, and every later `createTestDb()` is `new PGlite({ loadDataDir: template })`. That takes about 0.3 s instead of 2.3–3.7 s.
- **Close after each test:** `closeTestDbs()` closes every client opened since the last call. `apps/api/vitest.setup.ts` runs it in `afterEach`, and its `beforeAll` (60 s timeout) builds the template, so no test's own hook pays for the migrations.
- **Result:** peak worker memory went from 12 GB to 0.98 GB on 2 workers.

## How to spot it next time
- Watch worker memory during a run: `ps -eo rss,command | grep experimental-import-meta-resolve`. A worker that keeps growing points to unclosed resources.
- Any fixture that opens something (DB, server, socket) needs a matching close, in one central place rather than in every test.

## Tests that guard it
`apps/api/src/db/test-db.test.ts`:
- each clone is isolated and created in under 700 ms
- `closeTestDbs` closes every database it handed out
