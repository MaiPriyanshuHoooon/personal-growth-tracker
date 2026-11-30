# 040 Fixed-interval scheduler: 1/3/7/21/45, Sunday snap, monthly pool

⭐ Key: **A card's next due date is one pure function, `Scheduler.next(card, grade, reviewedOn)`: pass climbs the 1/3/7/21/45 ladder (3 and 7 snap to Sunday), 45 graduates to a monthly pool, miss restarts at +1. FSRS can replace it later without callers changing.**

## What it is
- **Ladder**: `STEPS = [1, 3, 7, 21, 45]`; `step` = index of the interval that produced the current `dueOn`. New card → step 0, due tomorrow.
- **Sunday snap**: when the next interval is 3 or 7, the due date moves to the Sunday on or after the raw date (weekly review day). 21 and 45 don't snap and get a "Re-solve from blank" badge.
- **Monthly pool**: pass at step 4 (or in the pool) → due the first Sunday of next month; each day shows up to 5 pool cards with distinct topics ([041](041-seeded-deterministic-shuffle.md)).

## Why we use it here
- Simple, predictable dates you can plan a week around; the theory is in [013](013-spaced-repetition.md).
- Behind a `Scheduler` type, so `ts-fsrs` can swap in once `review_logs` hold enough history.

## Diagram
```mermaid
stateDiagram-v2
  [*] --> s0: create (+1)
  s0 --> s1: pass (+3, snap Sun)
  s1 --> s2: pass (+7, snap Sun)
  s2 --> s3: pass (+21, re-solve)
  s3 --> s4: pass (+45, re-solve)
  s4 --> monthly: pass (1st Sun next month)
  monthly --> monthly: pass (1st Sun next month)
  s1 --> s0: miss (+1)
  s2 --> s0: miss
  s3 --> s0: miss
  s4 --> s0: miss
  monthly --> s0: miss
  s0 --> s0: miss
```

## Where it lives in this repo
- [`apps/api/src/modules/revision/domain/scheduler.ts`](../apps/api/src/modules/revision/domain/scheduler.ts): `STEPS`, `Scheduler`, `fixedIntervalScheduler`, `sundayOnOrAfter`, `firstSundayOfNextMonth`, `resolveFromBlank`.
- [`apps/api/src/modules/revision/repo.ts`](../apps/api/src/modules/revision/repo.ts): `reviewCard` calls `next` and writes a `review_logs` row in one transaction.
- Tests: [`scheduler.test.ts`](../apps/api/src/modules/revision/domain/scheduler.test.ts) tables (year rollover, leap February, December → January). Spec: [`docs/specs/m3-revision.md`](../docs/specs/m3-revision.md).

## Gotcha
- "Sunday on or after" is weekday maths: check fixture weekdays with `date -d` ([E025](errors/E025-test-fixture-wrong-weekday.md)).
- `reviewedOn` is the IST date ([033](033-time-zones-ist-date-from-utc.md)), never the UTC day.

## Self-quiz
1. A step-1 card (due after +3) is passed on Sat 2026-12-05. When is it next due, and at which step?
2. Why is `Scheduler` a type and not just a function call inside `reviewCard`?

<details><summary>Answers</summary>

1. Step 2, interval 7: 12-12 is a Saturday, so it snaps to Sun 2026-12-13.
2. So FSRS can be dropped in as another `Scheduler` with the same `next(card, grade, reviewedOn)` signature; repo and routes stay the same.
</details>
