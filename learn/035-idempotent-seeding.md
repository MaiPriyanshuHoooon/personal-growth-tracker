# 035 Idempotent seeding

⭐ Key: **`POST /plan/seed` checks "does this user already have a plan?" first. If yes, it does nothing and returns the existing plan with 200. The unique index `(user_id, name)` on `plans` is the backstop, so even a race can't write a second roadmap.**

## What it is
- **Idempotent**: doing it twice gives the same state as doing it once. A retry after a timeout or a double tap is safe.
- **Check, then act**: `seedRoadmap` returns `{ created: false }` if `findPlan(userId)` finds a row. The route maps `created` to 201 or 200 and always returns `getPlan`, so the client gets the same body either way.
- **Constraint as backstop**: the app check can lose a race (two requests both see "no plan"). The DB's unique index can't, so the second insert fails instead of writing a duplicate.

## Why we use it here
- The web app can call seed on first load without asking "did I already seed?". A network retry can't give you 2 × 813 tasks.
- Tracks are reused too (`ensureTrack` matches on `name` + `parentId`), so a "DSA" track you made earlier is linked to the plan instead of being cloned.
- Neon's HTTP driver has no interactive transactions, so a failure halfway is undone by hand: the `catch` deletes the plan's tasks and the plan row (weeks and phases go with it via `ON DELETE cascade`), then rethrows.

## Diagram
```mermaid
sequenceDiagram
  participant C as Client
  participant R as POST /plan/seed
  participant S as seedRoadmap
  participant DB as Postgres
  C->>R: seed
  R->>S: seedRoadmap(userId)
  S->>DB: select plan where user_id
  alt plan exists
    S-->>R: created false
    R-->>C: 200 + existing plan
  else none
    S->>DB: insert plans (unique user_id, name)
    S->>DB: ensure tracks, insert phases, weeks, tasks
    S-->>R: created true
    R-->>C: 201 + new plan
  end
  Note over DB: race: 2nd insert hits plans_user_id_name_idx and fails, no duplicate rows
```

## Where it lives in this repo
- [`apps/api/src/modules/planning/index.ts`](../apps/api/src/modules/planning/index.ts): `seedRoadmap`, `findPlan`, `ensureTrack`, and the compensating `catch`.
- [`apps/api/src/app.ts`](../apps/api/src/app.ts): `api.post("/plan/seed")` returns `created ? 201 : 200`.
- [`apps/api/drizzle/0003_chubby_blindfold.sql`](../apps/api/drizzle/0003_chubby_blindfold.sql): `CREATE UNIQUE INDEX "plans_user_id_name_idx"` (and `rest_days_user_id_date_idx`, so a date can't be marked as a rest day twice).
- Tests: [`planning.test.ts`](../apps/api/src/modules/planning/planning.test.ts) "is idempotent" (same task count, 7 tracks, 1 plan) and "reuses existing top-level tracks"; [`plan-routes.test.ts`](../apps/api/src/plan-routes.test.ts) "returns 201 first and 200 once seeded" (same `plan.id`).

## Gotcha
- In a true race the losing request gets a unique-violation error (a 500), not a 200. The data stays correct, but the response is an error. If that ever matters, catch `23505` and return the existing plan.
- `tracks` has no unique index, so the guard against duplicate tracks is only the plan insert. Tracks are created after it, so the losing request never reaches them.

## Self-quiz
1. Why is the `findPlan` check alone not enough?
2. Why does the route return the plan body on 200 instead of an empty response?

<details><summary>Answers</summary>

1. Two requests can both read "no plan" before either one inserts. Only a DB constraint is atomic. `plans_user_id_name_idx` makes the second insert fail.
2. So the client handles both cases the same way: parse `PlanResponse` and render. A retry looks exactly like the first success.
</details>
