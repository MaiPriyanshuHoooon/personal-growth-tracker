# 053 EWMA pace and percentile bands for a finish-date forecast

⭐ Key: **Pace is the EWMA of done minutes over the last 14 available days. Finish = ceil(remaining ÷ pace) available days from tomorrow. p75 gives the early date and p25 the late one. Pace 0 → `finish: null`, because otherwise the day-walking loop would never end.**

## What it is
- **EWMA** (exponentially weighted moving average): `pace = α·today + (1 − α)·pace`, with α = 2/(14+1) ≈ 0.133. Recent days count more, old days fade out, and one big day can't swing it.
- **Percentiles** of the same daily values make a band. p75 is a "good day" pace, so you finish early. p25 is a "slow day" pace, so you finish late.
- **Available day** = any day that isn't a rest day. Rest days are skipped both when measuring pace and when counting forward.

## Why we use it here
- A plain average over all time hides whether you've sped up or slowed down. EWMA follows the trend, and the band shows how sure we are.
- It's a pure function (no I/O), so table tests cover it fully.

## Worked example
Last 4 available days (oldest first): `[60, 0, 90, 60]` min. Remaining 600 min. α = 0.1333.

| step | value | pace |
|---|---|---|
| 1 | 60 | 60 (seed) |
| 2 | 0 | 0.133·0 + 0.867·60 = 52.0 |
| 3 | 90 | 0.133·90 + 0.867·52 = 57.1 |
| 4 | 60 | 0.133·60 + 0.867·57.1 = 57.5 |

- Sorted `[0, 60, 60, 90]`: p25 = 45, p75 = 67.5 (linear between ranks).
- finish = ceil(600/57.5) = **11** available days, early = ceil(600/67.5) = **9**, late = ceil(600/45) = **14**.
- Each count is walked forward from tomorrow, skipping rest days. `daysAhead` = goal − finish (negative means behind).

## Diagram
```mermaid
flowchart LR
  H[history: date → done min] --> W["last 14 non-rest days<br/>(missing = 0)"]
  W --> E[EWMA → pace]
  W --> P[p25 / p75]
  E --> G{pace ≤ 0?}
  G -->|yes| N["finish: null"]
  G -->|no| F["finishAt(pace)"]
  P --> F2["finishAt(p75) early<br/>finishAt(p25) late"]
  F --> D["daysAhead = goal − finish"]
```

## Where it lives in this repo
- [apps/api/src/modules/insights/domain/forecast.ts](../apps/api/src/modules/insights/domain/forecast.ts): `ewma`, `percentile`, `finishAt`
- [apps/api/src/modules/insights/domain/forecast.test.ts](../apps/api/src/modules/insights/domain/forecast.test.ts)
- UI: `ForecastCard` in [apps/web/src/insights/InsightsPage.tsx](../apps/web/src/insights/InsightsPage.tsx)

## Gotcha
- **Zero pace is an infinite loop.** `Math.ceil(600 / 0)` is `Infinity`, and `while (daysLeft > 0)` never ends, so the serverless function hangs until it times out. `finishAt` returns `null` when `minutesPerDay <= 0`, and `forecast` returns early on pace 0.
- The guard sits inside `finishAt` too, because pace can be > 0 while p25 is 0 (e.g. `[0, 0, 0, 90]`). Then `late` is `null` and the UI hides the band.

## Self-quiz
1. Why does a rest day neither lower the pace nor count toward finishing?
2. Pace is 40 and p25 is 0. What do `finish` and `late` return?

<details><summary>Answers</summary>

1. Rest days are left out of the 14-day window and skipped when walking forward. They're planned time off, not slow days.
2. `finish` is a real date (ceil(remaining/40) available days ahead). `late` is `null`, because `finishAt(0)` hits the guard instead of looping forever.
</details>
