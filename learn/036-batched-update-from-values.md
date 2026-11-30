# 036 Batched updates: `UPDATE … FROM (VALUES …)` vs N+1 round trips

⭐ Key: **A reschedule can move most of the 813 seeded tasks. One `UPDATE tasks … FROM (VALUES (id, date, pos, orig), …)` per 1000 rows makes that 1 round trip instead of 813, still scoped by `user_id`.**

## What it is
- **N+1 writes**: a loop doing `await db.update(tasks).set(…).where(eq(tasks.id, t.id))` once per row. Each one is a separate HTTP round trip to Neon (about 5–30 ms from `sin1`, much more on a cold start).
- **`UPDATE … FROM (VALUES …)`**: Postgres joins the target table against an inline table of new values and updates every matching row in one statement. It's also atomic, so either all the rows in the chunk move or none do.
- **Chunking**: Postgres allows at most 65 535 bind parameters per statement. With 4 per row, `UPDATE_CHUNK = 1000` (4000 params) stays far below that.

## Why we use it here
- Missing 30 Nov shifts the whole of phase 1 by a day ([034](034-reschedule-capacity-bin-filling.md)). That's hundreds of rows, and a Vercel function has a time budget.
- Only `changed` rows go in the batch (date or position differs), so a no-op run sends zero statements.
- The `where` keeps `and tasks.user_id = $userId`, so a forged id in `VALUES` can't touch another user's row ([027](027-tenant-isolation-userid-scoping.md)).

## Diagram
```mermaid
flowchart LR
  subgraph N1["N+1: 813 round trips"]
    A1[update id1] --> A2[update id2] --> A3[...] --> A4[update id813]
  end
  subgraph B["batched: 1 round trip"]
    V["VALUES (id, planned_date, position, original_date) x 813"] --> U["UPDATE tasks SET ... FROM v<br/>WHERE tasks.id = v.id AND tasks.user_id = $u"]
  end
```

```sql
update tasks set planned_date = v.planned_date, position = v.position,
       original_date = v.original_date, updated_at = now()
from (values ('…'::uuid, '2026-12-01'::date, 0::int, '2026-11-30'::date), …)
  as v(id, planned_date, position, original_date)
where tasks.id = v.id and tasks.user_id = $1;
```

## Where it lives in this repo
- [`apps/api/src/modules/planning/index.ts`](../apps/api/src/modules/planning/index.ts): `rescheduleOverdue` builds `values` with `sql.join(...)` and casts each param (`::uuid`, `::date`, `::int`), then runs `db.execute(sql\`update … from (values …)\`)` per chunk.
- Tests: [`planning.test.ts`](../apps/api/src/modules/planning/planning.test.ts) "moves forward without any day exceeding capacity" and "ignores another user's rest days and tasks"; [`plan-routes.test.ts`](../apps/api/src/plan-routes.test.ts) "M2 acceptance".

## Gotcha
- **Casts are required.** Bind params in `VALUES` arrive untyped. Without `::uuid` / `::date`, Postgres infers `text` and fails on `tasks.id = v.id` (`operator does not exist: uuid = text`). A `null` `original_date` also needs `::date`.
- Drizzle's `db.update()` can't express `FROM (VALUES …)`, so this is raw `sql`. Every value still goes through `${}` as a bound parameter, never string-concatenated, so there's no injection risk.

## Self-quiz
1. Why cast every value in `VALUES` instead of letting Postgres infer the types?
2. What keeps a batched update from touching another user's task if a bad id slips into `VALUES`?

<details><summary>Answers</summary>

1. Params in `VALUES` have no column type to borrow, so Postgres types them as `text`. Comparing with `uuid` / assigning to `date` then errors or needs implicit casts that don't exist.
2. `and tasks.user_id = $userId` in the `where`: the join only matches the caller's rows, so a foreign id updates nothing.
</details>
