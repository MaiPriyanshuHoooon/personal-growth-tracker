# 023 Neon serverless Postgres

⭐ Key: **Neon is real Postgres whose compute sleeps when idle and wakes on the next query. Functions connect through the pooled URL, migrations use the direct URL.**

## What it is
- **Neon**: managed Postgres (with pgvector) that keeps storage and compute apart. Storage lives in cloud object storage, and compute is a small Postgres VM that starts when needed.
- **Scale to zero**: after **5 min** with no queries the compute stops (so it costs ₹0), and the next query wakes it in under a second.
- **Branching**: a copy-on-write clone of the DB (schema and data) made in seconds. It's like a git branch for data, for example one branch per preview deployment.

## Why we use it here
- The Free plan needs no card. Limits: **1 GB storage**, **100 CU-hours/month** (1 CU = 1 vCPU + 4 GB RAM, so a 0.25 CU compute awake for 400 h uses the whole quota) and scale to zero after 5 min. One user fits easily.
- Region **AWS ap-southeast-1 (Singapore)**, next to Vercel `sin1`. Neon has no India region, and you can't change the region after the project is created.
- Dev and tests run on PGlite (Postgres in WASM), so day-to-day coding uses no Neon hours.

## Diagram
```mermaid
flowchart LR
  FN[Vercel Functions<br/>many short-lived instances] -->|"pooled URL (-pooler host)"| PB[PgBouncer<br/>transaction mode]
  PB --> C[Compute<br/>sleeps after 5 min]
  MIG[drizzle-kit migrate<br/>CI / laptop] -->|direct URL| C
  C --> S[(Storage<br/>main branch)]
  S -.copy-on-write.-> PR[(Branch: preview/feat-x)]
  PREV[Preview deploy] --> PR
```

## Pooled vs direct
- **Pooled** (host contains `-pooler`): PgBouncer shares a few real connections among thousands of clients. Use it for functions, because every instance opening its own connection would hit Postgres's connection limit.
- **Direct**: one real session. Use it for migrations, `pg_dump` and anything that needs session features (advisory locks, `SET`, `LISTEN`), which transaction pooling doesn't keep between queries.
- The Vercel-Neon integration sets `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct).

## Where it lives in this repo
- Hosting decision: [docs/plan.md](../docs/plan.md) ("Hosting change")
- Neon HTTP client: [`apps/api/src/db/client.ts`](../apps/api/src/db/client.ts) (`DATABASE_URL`, pooled). Migrating Neon with the direct URL is not wired yet. See [024 Drizzle](024-drizzle-orm-and-migrations.md).

## Gotcha
- Double cold start: an idle function plus a sleeping DB stack up on the first request of the day. Retry once on a connection timeout, and don't add a keep-alive ping, which would burn CU-hours.
- Restore history on Free is short, so it is not a backup. The nightly encrypted `pg_dump` artifact is the backup.

## Self-quiz
1. Why do migrations use the direct URL?
2. What does a branch per preview give us?

<details><summary>Answers</summary>

1. Migration tools rely on session state (locks, multi-statement transactions), and PgBouncer in transaction mode can hand each statement a different backend connection.
2. Each preview runs against its own copy of the data, so a risky migration or test data never touches production.
</details>
