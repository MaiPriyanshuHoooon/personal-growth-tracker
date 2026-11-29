# 024 Drizzle ORM + migrations

⭐ Key: **The schema is TypeScript. `drizzle-kit generate` diffs it into plain SQL files, and those same SQL files build the PGlite test DB and (later) Neon prod, so tests and prod never drift.**

## What it is
- **Drizzle ORM**: a thin, typed SQL builder. `pgTable(...)` declares a table, and `db.select().from(tracks).where(...)` reads almost like SQL, with column types inferred from the schema.
- **drizzle-kit generate**: compares `schema.ts` with the last snapshot in `drizzle/meta/` and writes the difference as a new numbered `.sql` file (`0000_bumpy_lionheart.sql`).
- **Migrator**: `migrate(db, { migrationsFolder })` runs every SQL file not yet recorded in the DB's `__drizzle_migrations` table, in `_journal.json` order.

## Why we use it here
- One source of truth: the schema file gives typed queries and the SQL in one place. No hand-written `CREATE TABLE` that can disagree with the code.
- Drivers are swappable. `drizzle-orm/pglite` in tests, `drizzle-orm/neon-http` in prod, same query code, because the repo takes a generic `PgDatabase`.
- SQL files are committed and reviewable in the PR, so a schema change is visible before it hits prod.

## Diagram
```mermaid
flowchart LR
  S[src/db/schema.ts<br/>pgTable users, tracks,<br/>metric_definitions] -->|npm -w apps/api run db:generate| K[drizzle-kit<br/>diff vs meta snapshot]
  K --> SQL[drizzle/0000_*.sql<br/>+ meta/_journal.json]
  SQL -->|migrate pglite/migrator| T[(PGlite in tests)]
  SQL -.->|drizzle-kit migrate, direct URL<br/>not wired yet| N[(Neon prod)]
  S -->|typed queries| R[modules/tracks/repo.ts]
  R --> T
  R --> N
```

## Where it lives in this repo
- Schema: [`apps/api/src/db/schema.ts`](../apps/api/src/db/schema.ts)
- Config: [`apps/api/drizzle.config.ts`](../apps/api/drizzle.config.ts) (`schema`, `out: ./drizzle`)
- Generated SQL: [`apps/api/drizzle/0000_bumpy_lionheart.sql`](../apps/api/drizzle/0000_bumpy_lionheart.sql), journal in [`drizzle/meta/`](../apps/api/drizzle/meta/_journal.json)
- Prod client: [`apps/api/src/db/client.ts`](../apps/api/src/db/client.ts) (`drizzle(neon(url), { schema })`, cached per instance)
- Test client: [`apps/api/src/db/test-db.ts`](../apps/api/src/db/test-db.ts)

## Gotcha
- Never edit an applied `.sql` file. The migrator only checks the journal, so a changed file is silently skipped on DBs that already ran it. Change `schema.ts` and generate a new migration.
- A self-reference (`tracks.parentId → tracks.id`) needs `(): AnyPgColumn => tracks.id`, or TS complains the table references itself before it is defined.

## Self-quiz
1. Why do tests run the generated SQL instead of a `push` of the schema?
2. What happens if you rename a column in `schema.ts` but forget `db:generate`?

<details><summary>Answers</summary>

1. Prod will run those exact SQL files. Testing against them proves the migration itself works, not just the TS schema.
2. Types change, but the DB keeps the old column. Any test that touches that column fails, because PGlite is built from the stale SQL. That failure is the early warning.
</details>
