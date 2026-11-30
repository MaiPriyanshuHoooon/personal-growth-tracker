# 031 Optimistic UI, undo toast and idempotent endpoints

⭐ Key: **Flip the checkbox and totals locally first, then call the server; on failure revert and show an alert. That's only safe because `complete` and `uncomplete` are idempotent: a retry or a double tap ends in the same state.**

## What it is
- **Optimistic update**: apply the change in the UI before the server answers, keep the previous value, and on error put it back and announce it (`role="alert"`). The tick feels instant even on a slow Neon cold start.
- **Undo toast**: after a tick, a "Marked done" message with an Undo button sits in an `aria-live="polite"` region for 5 s. Undo calls `uncompleteTask` and reverts locally. Unticking a done task needs no toast, it already is the undo.
- **Idempotent endpoint**: calling it twice gives the same result as calling it once. `POST /tasks/:id/complete` on an already-done task returns it unchanged and keeps the first `completedAt`; `uncomplete` on an open task is a no-op.

## Why we use it here
- Ticking is the most frequent action in the app. Waiting about 1 s per tick for a sleeping function would make it feel broken.
- Optimistic UI means requests can repeat (double tap, retry after a flaky network, Undo racing a slow complete). Idempotency makes repeats harmless. That's also why these are `POST /complete` and `POST /uncomplete`, not a `toggle`: a toggle sent twice undoes itself.
- Keeping the first `completedAt` keeps future streaks and insights honest: a re-sent complete can't move the finish time.
- "Today" is decided on the server in IST (UTC+5:30) from an injected `now` clock, not from the browser. Tests pin the clock and check the midnight edge without touching real time.

## Diagram
```mermaid
sequenceDiagram
  actor P as Priyanshu
  participant UI as TodayPage
  participant API as Hono /api
  participant R as tasks repo
  P->>UI: tick "Course lesson"
  UI->>UI: aria-checked=true, totals +75 min (optimistic)
  UI->>API: POST /tasks/:id/complete
  API->>R: completeTask(userId, id)
  alt already done
    R-->>API: row unchanged (first completedAt kept)
  else open
    R->>R: status=done, completedAt=clock.now()
    R-->>API: updated row
  end
  alt 2xx
    API-->>UI: Task
    UI->>P: "Marked done" + Undo (aria-live polite, 5 s)
    opt Undo within 5 s
      P->>UI: Undo
      UI->>UI: revert box and totals
      UI->>API: POST /tasks/:id/uncomplete (safe to repeat)
    end
  else 4xx/5xx
    API-->>UI: problem
    UI->>UI: revert box and totals
    UI->>P: role="alert", no toast
  end
```

## Where it lives in this repo
- [`apps/api/src/modules/tasks/repo.ts`](../apps/api/src/modules/tasks/repo.ts): `setStatus` returns the row as is when `current.status === status` (idempotency), sets `completedAt` from `clock.now()` only on a real change; `getToday` derives the day as `now + IST_OFFSET_MS` sliced to `YYYY-MM-DD`; `Clock = { now: () => Date }`
- [`apps/api/src/app.ts`](../apps/api/src/app.ts): `AppOptions.now` is passed into `createTasksService(db, { now })`, default `() => new Date()`; routes `GET /today`, `POST /tasks/:id/complete`, `POST /tasks/:id/uncomplete`, all behind `requireUser`
- [`apps/web/src/lib/api.ts`](../apps/web/src/lib/api.ts): `completeTask`, `uncompleteTask`, `getToday`, each response Zod-parsed with `Task` / `TodayResponse`
- [`apps/web/src/components/TodayPage.test.tsx`](../apps/web/src/components/TodayPage.test.tsx): `describe("TodayPage: optimistic tick")` uses a `never`-resolving route to show the box flips before the server answers; an `it.each` checks a failed tick and a failed untick both revert; `describe("TodayPage: undo toast")` checks the polite region, Undo, and 5 s auto-dismiss with fake timers (still there at 4900 ms, gone after 5100 ms)
- [`apps/api/src/modules/tasks/tasks.test.ts`](../apps/api/src/modules/tasks/tasks.test.ts): "completeTask is idempotent and keeps the first completedAt"; `describe("tasks service: default date is today in Asia/Kolkata")` with `18:29:59Z` -> same day, `18:30:00Z` -> next day
- Related: [027 Tenant isolation](027-tenant-isolation-userid-scoping.md), [023 Neon cold starts](023-neon-serverless-postgres.md), [010 TDD](010-tdd-red-green-refactor.md)

## Gotcha
- Revert to the **saved previous value**, not "the opposite of now". If Undo and a failed complete both "flip", they cancel out and the box ends up wrong.
- `new Date().toISOString().slice(0, 10)` gives the **UTC** date. From 00:00 to 05:29 IST that's still yesterday, so early-morning ticks would land on the wrong day. Add the +5:30 offset first (India has no DST, so a fixed offset works), and keep the date on the server so browser clocks don't matter.

## Self-quiz
1. Why are there two endpoints (`complete`, `uncomplete`) instead of one `toggle`?
2. Why does the tasks repo take a `clock` instead of calling `new Date()` inside `getToday`?

<details><summary>Answers</summary>

1. A toggle isn't idempotent: if a retry or double tap sends it twice, the task flips back. "Set to done" and "set to open" give the same end state however many times they arrive, and complete keeps the first `completedAt`.
2. So tests can pin time to exact instants like `2026-11-30T18:29:59Z` and `18:30:00Z` and prove the IST midnight boundary. Real time would make those tests flaky and impossible to target.
</details>
