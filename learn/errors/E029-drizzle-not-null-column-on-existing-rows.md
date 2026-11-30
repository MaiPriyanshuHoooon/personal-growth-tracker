# E029 · drizzle-kit generated `ADD COLUMN … NOT NULL` for a table that has rows

⭐ Key: **`drizzle-kit generate` wrote `ADD COLUMN "label" text NOT NULL`. Prod `metric_definitions` already has rows, so Postgres would reject it. Hand-edit to nullable → backfill → NOT NULL.**

## Symptom
Generated 0007 line:
```sql
ALTER TABLE "metric_definitions" ADD COLUMN "label" text NOT NULL;
```
Postgres error on any database with existing rows (prod Neon):
```text
ERROR:  column "label" of relation "metric_definitions" contains null values
```

## Root cause
- Drizzle compares the schema files, not the data. It doesn't know the table already has rows.
- A new column with no default starts as NULL in every existing row, which breaks `NOT NULL` straight away.

## Fix
Before (generated):
```sql
ALTER TABLE "metric_definitions" ADD COLUMN "label" text NOT NULL;
```
After (hand-edited, [0007_m1_leftovers.sql](../../apps/api/drizzle/0007_m1_leftovers.sql)):
```sql
ALTER TABLE "metric_definitions" ADD COLUMN "label" text;--> statement-breakpoint
UPDATE "metric_definitions" SET "label" = "key";--> statement-breakpoint
ALTER TABLE "metric_definitions" ALTER COLUMN "label" SET NOT NULL;
```
Concept: [051 Safe backfill migration](../051-safe-backfill-migration.md).

## How to spot it next time
- After `drizzle-kit generate`, search the new SQL for `ADD COLUMN … NOT NULL` with no `DEFAULT` on a table that existed before. Every hit needs a backfill.
- Ask: "does prod have rows in this table?" Tests on an empty DB won't fail.

## Guarding test
- [apps/api/src/tracks-routes.test.ts](../../apps/api/src/tracks-routes.test.ts) runs every migration on PGlite ([test-db.ts](../../apps/api/src/db/test-db.ts)), creates template tracks, and checks that each template metric has a non-empty `label` ("lists the %s template metrics with labels").
- Limit: PGlite starts empty, so 0007 runs with no rows and this test would **not** reproduce the error itself. The review rule above is the main guard.

## Self-quiz
1. Why did tests pass even with the generated SQL?
2. What three statements replace a single `ADD COLUMN x NOT NULL`?

<details><summary>Answers</summary>

1. The test DB has no rows when migrations run, so there are no NULLs to violate the constraint.
2. `ADD COLUMN x` (nullable), `UPDATE … SET x = <value>`, `ALTER COLUMN x SET NOT NULL`.
</details>
