# 034 Reschedule: capacity bin-filling that walks forward

⭐ Key: **Missed open tasks are re-placed in plan order onto the first day from today that isn't a rest day and still has room under the daily cap. A cursor that only moves forward keeps the order, so every task lands exactly once and a second run changes nothing.**

## What it is
- **Bin-filling**: each day is a bin of `capacityMinutes` (120). Walk open tasks sorted by `(plannedDate, position)`. Put each one on the first day `>= max(its date, cursor)` that is not a rest day and has room.
- **Cascade**: if a missed task fills today, today's own tasks no longer fit, so they move to tomorrow, and so on. The push only shrinks where a day has slack.
- **originalDate**: set to the task's date the first time it moves (`task.originalDate ?? task.plannedDate`) and kept on every later move, so the UI can say "moved from 30 Nov".

## Why we use it here
- Miss a day and the roadmap still holds: nothing gets lost, no day goes over 120 min, and the order of study is kept.
- It's a pure function (`reschedule(tasks, options)`), so the rules get table-tested without a DB. The service only loads rows and writes back the ones that changed ([036](036-batched-update-from-values.md)).

## Diagram
```mermaid
flowchart TD
  L["load: open tasks + any task dated today or later"] --> D["seed bins: done tasks from today on<br/>use capacity and bump nextPosition"]
  D --> S["sort open tasks by plannedDate, position"]
  S --> P["date = max(task.plannedDate, cursor)"]
  P --> Q{"rest day?<br/>or bin non-empty and used + minutes > cap?"}
  Q -->|yes| N["date = date + 1"] --> Q
  Q -->|no| PL["place: used += minutes, position = nextPosition++<br/>originalDate kept, or set on first move"]
  PL --> C["cursor = date"] --> P
  PL --> W["write back only rows whose date or position changed"]
```

### Worked example: 30 Nov missed, run on 1 Dec
Seeded plan: Mon 30 Nov and Tue 1 Dec each hold 4 blocks = 120 min. Nothing done. `today = 2026-12-01`, cap 120, cursor starts at 1 Dec.

| Task (from) | Try | Bin used before | Fits? | Lands | originalDate |
|---|---|---|---|---|---|
| Recall 10 (30 Nov) | 1 Dec | 0 | yes | 1 Dec, pos 0 | 30 Nov |
| AI course 75 (30 Nov) | 1 Dec | 10 | yes | 1 Dec, pos 1 | 30 Nov |
| Notes 5 (30 Nov) | 1 Dec | 85 | yes | 1 Dec, pos 2 | 30 Nov |
| Google Skills 30 (30 Nov) | 1 Dec | 90 | yes (=120) | 1 Dec, pos 3 | 30 Nov |
| Recall 10 (1 Dec) | 1 Dec | 120 | no → 2 Dec | 2 Dec, pos 0 | 1 Dec |
| AI course 75 (1 Dec) | 2 Dec | 10 | yes | 2 Dec, pos 1 | 1 Dec |
| ... 2 Dec's own tasks | 2 Dec full | 120 | no → 3 Dec | 3 Dec | 2 Dec |

- Phase 1 days are all exactly 120 (Sundays too, thanks to Google Skills), so the whole phase shifts one day. From phase 2 the Sundays are 90 min, so the push starts to be absorbed there. Tasks may split across days, but never reorder.
- Result: 30 Nov is empty, 1 Dec has the 30 Nov blocks with `originalDate = "2026-11-30"`, no day goes over 120. That's the M2 acceptance test.

### Why nothing doubles up
- Each open task goes into `placed` once by id, and the output is `tasks.map(t => placed.get(t.id) ?? t)`: same rows in, same rows out.
- Done tasks from today on count toward capacity but never move. Skipped tasks never move and use no capacity.
- The cursor never goes back, so a later task can't jump ahead of an earlier one.
- **Idempotent**: after one run every open task is already on or after today, packed in order. Running it again rebuilds the same bins, so `changed` is empty and `moved` is 0.

## Where it lives in this repo
- [`apps/api/src/modules/planning/domain/reschedule.ts`](../apps/api/src/modules/planning/domain/reschedule.ts): the pure algorithm (`dayAt`, `cursor`, the `while` loop).
- [`apps/api/src/modules/planning/domain/dates.ts`](../apps/api/src/modules/planning/domain/dates.ts): `addDays` on `YYYY-MM-DD` in UTC, so there's no DST drift.
- [`apps/api/src/modules/planning/index.ts`](../apps/api/src/modules/planning/index.ts): `rescheduleOverdue` loads rows scoped by `userId`, plus the plan's `dailyCapacityMin` and rest days.
- Route: `POST /plan/reschedule` in [`apps/api/src/app.ts`](../apps/api/src/app.ts). Leave out `date` and it defaults to IST today ([033](033-time-zones-ist-date-from-utc.md)).
- Tests: [`reschedule.test.ts`](../apps/api/src/modules/planning/domain/reschedule.test.ts) (`it.each` table: cascade, rest days, oversize, done/skipped, plus "is idempotent"), [`planning.test.ts`](../apps/api/src/modules/planning/planning.test.ts), [`plan-routes.test.ts`](../apps/api/src/plan-routes.test.ts) "M2 acceptance".

## Gotcha
- **The oversize rule**: the room check is `used > 0 && used + minutes > cap`. Without `used > 0`, a 200-min task would never fit anywhere and the `while` would loop forever. Now it sits alone on an empty day.
- `moved` counts only date changes, but rows whose position alone changed get written too. Comparing both keeps a second run at zero writes.

## Self-quiz
1. Today is 2 Dec. A done 100-min task is on 2 Dec and a missed 30-min task is from 1 Dec. Where does the missed one land, and why?
2. Why does the second run of `reschedule` on its own output change nothing?

<details><summary>Answers</summary>

1. 3 Dec. The done task uses 100 of today's 120, and 100 + 30 > 120, so the cursor walks to 3 Dec.
2. Every open task is already on or after today, in plan order, and packed by the same rules, so each lands on the date and position it already has. `originalDate` is only set when the date changes, so it stays put too.
</details>
