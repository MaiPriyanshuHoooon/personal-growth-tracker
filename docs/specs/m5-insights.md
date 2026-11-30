# M5 Insights: forecast, streaks, charts, auto-insights, Sunday report

All maths are pure functions in `apps/api/src/modules/insights/domain/`, computed on read from tasks, review logs, mock sessions, tempo logs and practice sessions (no projection tables yet; ≤ 1 year of data). IST days throughout. `GOAL_DATE = "2027-07-25"`.

## Domain
- `forecast({ remainingMin, history: {date, plannedDoneMin}[], today, restDays })`:
  - pace = EWMA (α = 2/(14+1)) of completed planned minutes per available (non-rest) day over the last 14 available days; p25/p75 of those daily values.
  - finish = map ceil(remaining / pace) available days onto the calendar from tomorrow, skipping rest days; band from p75 (early) and p25 (late) pace. pace 0 → `{ finish: null }`.
  - returns `{ pace, finish, early, late, goal: GOAL_DATE, daysAhead }` (`daysAhead` = goal − finish in days, negative when late).
- `streak({ days: {date, minutes}[], restDays, today, thresholdMin = 30 })`:
  - day state active (≥ threshold) | rest | frozen | missed; earn 1 freeze per 7 active days, hold ≤ 2, auto-consume on a missed day (oldest first in time order).
  - streak counts back from yesterday through active/rest/frozen; today adds 1 if active; `atRisk` = today not yet active.
  - returns `{ current, longest, freezes, atRisk, states: {date, state}[] }`.
- `planVsActual(weeks)` → per plan week `{ weekNo, plannedMin, doneMin }`.
- `revisionHealth(reviewLogs, cards, today)` → `{ due, overdue, recall30d (pass ratio, null when none), byTopic: {topic, recall, reviews}[] }`.
- `mockTrend(sessions)` → completed sessions by date with the mean of the five criteria; `skillRadar(sessions)` → mean per criterion over the last 5 completed.
- `timePatterns(tasks)` → minutes by 2-hour bucket of `startLocal` (completed tasks only) and `bestWindow`.
- `constellation(cards, reviewLogs)` → topics as stars: `{ topic, mastered (≥1 card in monthly pool and recall ≥ 0.8), brightness 0–1 }`.
- `autoInsights(input)` → rules returning `{ type, severity info|warn, data }`, each with a fixed English template on the web side: `behind_goal` (daysAhead < 0), `streak_at_risk`, `low_recall_topic` (recall < 0.6 with ≥ 5 reviews), `best_window`, `bpm_flat` (reuse guitar `bpmFlat` via guitar index), `cards_overdue` (> 10).
- `sundayReport(input, weekStart)` → `{ week, doneMin, plannedMin, streak, cardsReviewed, recall, mocks, bestBpm, insights }` for the Mon–Sun week ending on the Sunday.

## API (requireUser)
- `GET /insights/summary?date=` → `{ forecast, streak, revision, insights }`
- `GET /insights/charts?date=` → `{ planVsActual, mockTrend, skillRadar, timePatterns, constellation }`
- `GET /insights/report?week=YYYY-MM-DD` (a Sunday, default last Sunday) → `SundayReport`
- `GET /rest-days`, `POST /rest-days {date}` (201, idempotent), `DELETE /rest-days/:date`.

## Web (Insights tab, replacing heatmap-only)
- Top: forecast card (finish date vs 25 Jul 2027, band, "N days ahead/behind"), streak card (current, longest, freezes as snowflakes, at-risk note), auto-insight list.
- Heatmap (existing) with drill-down.
- Charts (Recharts, lazy-loaded chunk): plan vs actual bars, mock trend line, skill radar, time-of-day bars, revision health by topic. Each chart has a title stating its question and an accessible table fallback (`<details>` "Show data").
- Constellation: SVG stars, mastered topics bright; reduced motion → no twinkle.
- Sunday report: card on Sundays (and "Last week" button any day) with the report numbers.
