# 047 Progressive overload as a pure function

⭐ Key: **Tempo coaching is three pure functions over the tempo log: `bestCleanBpm`, `nextTargetBpm` and `bpmFlat`. They take data in and return a number or boolean, with no DB, no clock and no I/O, so one table-driven test covers every rule.**

## What it is
- **Progressive overload**: raise the load only after you can handle the current one. For guitar that means: 3 clean runs at the same BPM, then go up +5, but never above the exercise's `target_bpm`.
- **Back-off**: if the last run was sloppy, drop to the last clean BPM − 5 (floor 20). If there is no clean run yet, use the last BPM − 5.
- **Plateau check**: `bpmFlat(logs, today, 14)` is true when the best clean BPM in the last 14 days is no higher than the best before them. It is false if there is no "before" to compare with.

## Why we use it here
- The rules are the product. Keeping them pure means a test needs no PGlite and no fake clock, just arrays ([010](010-tdd-red-green-refactor.md)).
- `today` comes in as an argument (IST date from [033](033-time-zones-ist-date-from-utc.md)), so the route decides what "today" is and the function stays pure.
- The same functions serve the API (`suggested` on `GET /guitar/exercises/:id/tempo`) and M5 insights (`bpmFlat`).

## Worked table (target 120, oldest log first)
| # | Log | Last 3 | `nextTargetBpm` | `bestCleanBpm` |
|---|---|---|---|---|
| 1 | 80 clean | 1 log only | 80 (hold) | 80 |
| 2 | 80 clean | 2 logs | 80 (hold) | 80 |
| 3 | 80 clean | 80✓ 80✓ 80✓ | **85** (+5) | 80 |
| 4 | 85 sloppy | last not clean | **75** (last clean 80 − 5) | 80 |
| 5 | 80 clean | 85✗ 80✓ 80✓ | 80 (hold) | 80 |
| 6 | 80 clean | 85✗ 80✓ 80✓ | 80 (hold) | 80 |
| 7 | 80 clean | 80✓ 80✓ 80✓ | **85** | 80 |

- Cap: with target 82, row 3 gives `min(82, 85)` = 82.
- `bpmFlat` with today `2026-12-14`: the window starts `12-01`. If the best clean before is 80 and inside is 80 (or there are no clean logs inside), it is flat. If inside is 85, it is not flat.

## Diagram
```mermaid
flowchart TD
  L[logs oldest→newest] --> E{any logs?}
  E -->|no| N[null]
  E -->|yes| C{last clean?}
  C -->|no| D["max(20, lastClean−5)"]
  C -->|yes| S{last 3 clean<br/>at same bpm?}
  S -->|yes| U["min(target, bpm+5)"]
  S -->|no| H[hold last bpm]
```

## Where it lives in this repo
- [`apps/api/src/modules/guitar/domain/progress.ts`](../apps/api/src/modules/guitar/domain/progress.ts): the three functions and the `STEP_BPM`, `MIN_BPM`, `STREAK_LENGTH` constants.
- [`progress.test.ts`](../apps/api/src/modules/guitar/domain/progress.test.ts): table cases.
- [`guitar-routes.test.ts`](../apps/api/src/guitar-routes.test.ts): `best` and `suggested` through the route.

## Gotcha
- Order matters. The functions expect logs **oldest first**, but the API returns them newest first. The guitar `repo.ts` passes `chronological` and reverses only the copy it returns. If you pass the newest-first list, "last 3" reads the wrong end.
- `bpmFlat` compares `YYYY-MM-DD` strings with `<`. That only works because the format is zero-padded ISO.

## Self-quiz
1. Logs: 90✓, 90✓, 95✗. What does `nextTargetBpm` suggest, and why not 90?
2. Why does `bpmFlat` return `false`, not `true`, for a brand new exercise?

<details><summary>Answers</summary>

1. 85. The last log is sloppy, so it backs off from the last clean BPM (90) by 5. Holding at 90 would ignore the sloppy run.
2. There is no "before" best to compare against, so there is nothing to call a plateau. Flagging a new exercise would be a false insight.
</details>
