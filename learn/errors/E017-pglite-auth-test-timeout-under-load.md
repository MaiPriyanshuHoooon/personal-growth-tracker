# E017 · Auth test times out at 5 s under full-suite load

⭐ Key: **API tests boot a fresh PGlite (WASM Postgres) and hash passwords with scrypt; under the parallel full suite that can pass 5 s, so the api project sets `testTimeout: 20_000`.**

## Symptom
Pre-commit hook, `npm test`:
```text
FAIL |@pgt/api| src/auth.test.ts > auth: sign-up sets a hardened session cookie > http baseURL
TestTimeoutError: Test timed out in 5000ms.
```
The same test passed in the two previous runs a few minutes earlier (flaky).

## Root cause
- Each case calls `createTestApp`, which starts PGlite, runs every migration, then signs up (scrypt is deliberately CPU-heavy).
- Vitest runs all projects in parallel workers, so CPU contention pushes one case past Vitest's default 5000 ms.

```mermaid
flowchart LR
  A[createTestApp] --> P[PGlite boot + migrations]
  P --> S[sign-up: scrypt hash]
  S -->|parallel workers compete for CPU| T{"> 5 s?"}
  T -->|default timeout| F[TestTimeoutError]
  T -->|testTimeout 20 s| OK[pass]
```

## Fix
[`apps/api/vitest.config.ts`](../../apps/api/vitest.config.ts): add `test: { testTimeout: 20_000 }` for the api project only. Web and contracts keep the 5 s default.

## Spot it next time
- A `TestTimeoutError` in an api test that passes when run alone, usually near `createTestApp` or sign-up.
- If runs get slow overall, share one PGlite per file and reset tables instead (tracked in `docs/tech-debt.md`).

## Guard
The full suite in the pre-commit hook and CI; `auth.test.ts` "sign-up sets a hardened session cookie".
