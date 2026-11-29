# 002 Modular monolith

⭐ Key: **One deployable app split into modules that may only call each other through a public `index.ts`.**

## What it is
- One process (plus a worker), one database, one deploy, but code is cut into modules by business area.
- Each module has a public surface (`index.ts`) and private internals (service, repo, domain).
- The wall is enforced by a lint rule, not by a network, so crossing it is a build error.

## Why we use it here
- One developer, one ₹0 VM: microservices would add network calls, retries, many deploys and distributed debugging for no gain.
- Clean walls keep the option open: a module with a tidy `index.ts` can be split out later if it ever needs to scale alone.
- Function calls are fast and transactions across modules are still possible in one DB.

## Diagram
```mermaid
flowchart TB
  R[routes] --> AI[activity/index.ts]
  AI -->|allowed| PI[planning/index.ts]
  PI --> PIN[planning: service · repo · domain]
  AI --> AIN[activity: service · repo · domain]
  AIN -.->|blocked by eslint-plugin-boundaries| PIN
  PIN --> DB[(Postgres)]
  AIN --> DB
```
- Excalidraw: [diagrams/002-modular-monolith.excalidraw](diagrams/002-modular-monolith.excalidraw)

## Module layout
```
apps/api/src/modules/planning/
  index.ts      export { planningService } only
  routes.ts     HTTP + Zod parse
  service.ts    use cases, authz by userId
  repo.ts       Drizzle queries, always scoped by userId
  domain/       pure functions (reschedule), unit-tested first
```
- Other modules write `import { planningService } from "../planning"`, never `../planning/repo`.

## Monolith vs microservices
| | Modular monolith | Microservices |
|---|---|---|
| Deploys | 1 | 1 per service |
| Cross-module call | function call | network call that can fail |
| Transactions | one DB transaction | sagas / eventual consistency |
| Fits | small team, one box | many teams, independent scaling |

## Where it lives in this repo
- `apps/api/src/modules/<m>/index.ts` (planned)
- Boundary lint config in the api ESLint setup, run in CI (planned)

## Gotcha
- Reaching into another module's repo "just this once" rots the walls fast; the lint rule exists to stop it.
- Shared tables across modules hide coupling; each table belongs to one module.

## Self-quiz
1. What stops `activity` from importing `planning/repo.ts`?
2. Name one cost microservices would add for a solo developer.

<details><summary>Answers</summary>

1. `eslint-plugin-boundaries` in CI: only `index.ts` is an allowed import target across modules.
2. Any of: network failure handling, multiple deploys, distributed tracing, no shared transactions.
</details>
