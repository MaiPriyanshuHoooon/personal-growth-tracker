# 051 Safe backfill migration + unique index

⭐ Key: **To add a required column to a table that already has rows, use three steps: add it nullable, fill it with `UPDATE`, then `SET NOT NULL`. A unique index makes "duplicate → 409" hold even when two requests race.**

## What it is
- `ADD COLUMN x NOT NULL` with no default fails as soon as any row exists, because those rows would hold NULL.
- **Backfill**: add the column as nullable, `UPDATE` every row with a sensible value (for us, `label = key`), then `ALTER … SET NOT NULL`.
- **Unique index** `(track_id, key)`: the database itself refuses a second row with the same pair, whatever the app code checked first.

## Why we use it here
- Prod `metric_definitions` already had template rows when 0007 added `label`.
- A "check, then insert" in code is not enough: two requests can both pass the check. The index plus `onConflictDoNothing().returning()` gives 0 rows, and 0 rows means 409.

## Diagram
```mermaid
flowchart TD
  A["ADD COLUMN label text (nullable)"] --> B["UPDATE SET label = key"]
  B --> C["ALTER COLUMN label SET NOT NULL"]
  C --> D["CREATE UNIQUE INDEX (track_id, key)"]
  R1[POST Focus] --> I{insert ON CONFLICT DO NOTHING}
  R2[POST focus, same moment] --> I
  I -->|1 row| OK[201]
  I -->|0 rows| DUP[409]
```

## Where it lives in this repo
- [apps/api/drizzle/0007_m1_leftovers.sql](../apps/api/drizzle/0007_m1_leftovers.sql) (lines 15–17 backfill, line 21 index)
- [apps/api/src/modules/tracks/repo.ts](../apps/api/src/modules/tracks/repo.ts) `createMetric`
- Error story: [E029](errors/E029-drizzle-not-null-column-on-existing-rows.md)

## Gotcha
- `drizzle-kit generate` writes the one-line `NOT NULL` version. Hand-edit it before committing.
- `CREATE UNIQUE INDEX` fails if duplicates already exist. Check for them first on a table that has data.

## Self-quiz
1. Why not `ADD COLUMN label text NOT NULL DEFAULT ''`?
2. Two requests insert "Focus" on one track at the same moment. What stops both of them getting 201?

<details><summary>Answers</summary>

1. It would work, but every old row would get an empty label. The backfill gives each row a real value (`key`).
2. The unique index on `(track_id, key)`. The second insert hits the conflict, returns 0 rows, and the repo throws `DuplicateMetricError`, which becomes 409.
</details>
