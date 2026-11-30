# 055 Compute-on-read vs projections

⭐ Key: **Insights store nothing. Each request reads raw rows through other modules' `index.ts` and runs pure functions on them. Projection tables (precomputed, updated by events) come later, and only when a measured read gets too slow.**

## What it is
- **Compute-on-read**: work out the answer from the source data at request time. There's no stored copy, so it can never be stale.
- **Projection** (read model): a table kept up to date from events (e.g. `daily_minutes`, `streak_state`). Reads are fast, but now there's a second copy that has to stay in sync.
- The insights module owns only `rest_days`. It reads tasks, reviews, mocks and tempo logs through `tasks/`, `revision/`, `interview/`, `guitar/` and `planning/` `index.ts`.

## Why we use it here
- ≤ 1 user and ≤ 1 year of data comes to a few thousand rows, which takes milliseconds to read. A projection would add an event handler, a backfill and drift bugs for no gain.
- Module walls stay clean ([002](002-modular-monolith.md)): insights never touches another module's tables. When a module changes its schema, only its own `index.ts` contract has to hold.
- Pure domain functions are the same code either way. A projection later would just feed them pre-aggregated input.

## Diagram
```mermaid
flowchart LR
  subgraph Now[Now: compute on read]
    T[tasks/index.ts] & R[revision/index.ts] & I[interview/index.ts] & G[guitar/index.ts] --> Repo[insights/repo.ts]
    Repo --> D["domain/*.ts (pure)"] --> API["GET /insights/*"]
  end
  subgraph Later[Later, if slow]
    EV[task.completed event] --> PJ[(projection table)] --> D2[same domain fns]
  end
```
Lasting picture: [diagrams/055-compute-on-read-vs-projections.excalidraw](diagrams/055-compute-on-read-vs-projections.excalidraw)

## When to add a projection
- p95 of `/insights/summary` above ~500 ms on Neon after warm-up, or
- the data window grows past a year or several users, or
- the same aggregate gets recomputed on every page and has become a hot path.
- Then project one aggregate (e.g. minutes per IST day), backfill it once, and keep the pure functions unchanged. See [014](014-events-and-outbox.md).

## Where it lives in this repo
- [apps/api/src/modules/insights/repo.ts](../apps/api/src/modules/insights/repo.ts): imports only `../<module>/index.js`
- [apps/api/src/modules/insights/index.ts](../apps/api/src/modules/insights/index.ts)
- Spec line "no projection tables yet": [docs/specs/m5-insights.md](../docs/specs/m5-insights.md)

## Gotcha
- Compute-on-read multiplies queries per request. Fetch each module's data once and pass it to every domain function. Don't re-query inside a loop.
- Every cross-module read must still be `userId`-scoped. The other module's service enforces that, not insights.

## Self-quiz
1. Why not import `tasks/repo.ts` directly into insights when it's faster to write?
2. What has to be true before you add a `daily_minutes` projection?

<details><summary>Answers</summary>

1. It breaks the module wall. Insights would depend on tasks' private tables, so a tasks schema change could silently break insights.
2. A measured slow read (not a guess), plus a plan for event updates and a one-time backfill. The domain functions stay as they are.
</details>
