# E020 · Full-suite timeouts when several test runs share the CPU

⭐ Key: **PGlite-backed API tests that pass alone (33/33) timed out in full `npm test` because two full suites (a worktree and main) ran at once on a CPU at load average ~23. Run suites one at a time; don't raise timeouts again.**

## Symptom
Full `npm test` in main while an agent worktree was also running its full suite:
```text
FAIL |@pgt/api| ... TestTimeoutError: Test timed out in 20000ms.
```
Same file run alone: 33/33 passed. `uptime` showed `load averages: ~23`.

## Root cause
- Each API case boots PGlite (WASM Postgres) + runs migrations; auth cases also hash with scrypt. All CPU-bound.
- Vitest already uses one worker per core. Two full suites in parallel = roughly 2x workers per core, so every case runs at half speed or worse, and the slowest pass even the 20 s budget from [E017](E017-pglite-auth-test-timeout-under-load.md).
- Not a code bug: nothing in the scene commits touched the API.

```mermaid
flowchart LR
  W[worktree npm test] --> CPU[(CPU: load ~23)]
  M[main npm test] --> CPU
  CPU --> P[PGlite boot + scrypt slow] --> T[TestTimeoutError]
  S[one suite at a time] --> OK[33/33 pass]
```

## Fix
Before (process):
```sh
# worktree and main at the same time
npm test & (cd ../worktree && npm test)
```
After:
```sh
uptime
npm test
```
- Wait for the other run to finish (or run only the changed workspace, e.g. `npm test -w @pgt/web`) before the full suite.
- Keep `testTimeout: 20_000` as is. Raising it further would hide real slowness.

## How to spot it next time
- Timeouts in files you didn't touch, mostly near `createTestApp` / sign-up.
- Rerun just that file (`npx vitest run apps/api/src/auth.test.ts`). Passes alone = contention, not a bug.
- `uptime`: load average well above the core count = something else is eating the CPU. Check for other `vitest` processes (`ps aux | grep vitest`).

## Guarding test
- No code test can guard this; the guard is the process rule. The full suite in the pre-commit hook and CI (one run, nothing parallel) stays the source of truth.
- Long-term fix if it keeps happening: share one PGlite per file and reset tables (tracked in [`docs/tech-debt.md`](../../docs/tech-debt.md)).

## Self-quiz
1. The test passes alone and fails in the full run. What two checks tell contention apart from a real bug?
2. Why not bump `testTimeout` to 60 s?

<details><summary>Answers</summary>

1. Rerun the single file (passes = not the code), and `uptime` / `ps` (high load or another vitest = contention).
2. It masks real regressions (a slow query or a hang now takes a minute to surface) and doesn't fix the cause, which is two suites fighting over the CPU.
</details>
