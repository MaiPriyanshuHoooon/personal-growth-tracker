# 054 Streak state machine with rest days and freezes

⭐ Key: **Each past day becomes exactly one of active, rest, frozen or missed. You earn 1 freeze for every 7th active day (holding at most 2), and a non-rest miss uses one up automatically. Only "missed" breaks the run. Today can add 1 but never uses a freeze.**

## What it is
- A walk from the first logged day to yesterday. Each day's state depends on that day's minutes, the rest-day set and the freezes held *at that moment*.
- **Earn**: a running count of active days. Whenever it hits a multiple of 7, freezes = min(2, freezes + 1). The count is never reset by a miss.
- **Consume**: a day that isn't active and isn't a rest day uses one freeze if any are held (→ frozen), otherwise it's missed.

## Why we use it here
- Rest days are planned, so they shouldn't break a streak. A freeze forgives a real slip without making streaks meaningless.
- Walking in time order makes "oldest first" automatic: a freeze is used on the first miss after it was earned.

## Diagram
```mermaid
stateDiagram-v2
  direction LR
  [*] --> Classify
  Classify --> Active: minutes ≥ 30
  Classify --> Rest: date in restDays
  Classify --> Frozen: not active, not rest, freezes > 0
  Classify --> Missed: not active, not rest, freezes = 0
  Active --> Classify: run+1, activeDays+1, every 7th → freeze (max 2)
  Rest --> Classify: run+1
  Frozen --> Classify: run+1, freezes−1
  Missed --> Classify: run = 0
```
Today: `current = run + (today active ? 1 : 0)`, `atRisk = !activeToday`.

## Where it lives in this repo
- [apps/api/src/modules/insights/domain/streak.ts](../apps/api/src/modules/insights/domain/streak.ts)
- [apps/api/src/modules/insights/domain/streak.test.ts](../apps/api/src/modules/insights/domain/streak.test.ts): one table of 17 rows plus a states table
- UI: `StreakCard` (snowflakes) in [apps/web/src/insights/InsightsPage.tsx](../apps/web/src/insights/InsightsPage.tsx)

## Gotcha
- The active-day count runs across misses. So 6 active days, a miss, then 1 active day still earns a freeze on that 7th day. Fixtures got this wrong twice: [E030](errors/E030-streak-freeze-fixture-miscount.md).
- Active is checked before rest. A day that is both a rest day and ≥ 30 min counts as active and does earn toward a freeze.

## Self-quiz
1. 14 active days, then 3 missed days, then 1 active day yesterday. What are `current` and `freezes`?
2. Why doesn't a missed *today* use a freeze?

<details><summary>Answers</summary>

1. The two freezes cover the first two misses, and the third breaks the run. `current` = 1, `freezes` = 0, `longest` = 16.
2. Today isn't over. It only sets `atRisk`, and the day gets classified once it's in the past.
</details>
