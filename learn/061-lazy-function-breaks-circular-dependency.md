# 061 Breaking a circular module dependency with a lazy function

⭐ Key: **Interview needs insights, and insights needs interview. Pass interview a small wrapper that looks up `insights` only when it's called, so you can build interview first and insights second.**

## What it is
- `insights` is built with `interview` (it reads its data through `interview/index.ts`). `interview` needs `insights.getSummary` to give `insights_analyst` its `<insights>` block.
- `lateInsights = { getSummary: (u, d) => insights.getSummary(u, d) }`. The arrow refers to a `const` that's declared later in the same function.
- That's safe, because the arrow only runs per request, long after `createServices` has returned.

## Why we use it here
- Each module's `Deps` uses `Pick<…>` with only the methods it needs, so the cycle is two small interfaces and not two whole services.
- No setter, no mutable `let`, no event bus. One line in the composition root.
- Modules still import only each other's types. The value is wired in [app.ts](../apps/api/src/app.ts), the single composition root ([002](002-modular-monolith.md)).

## Diagram
```mermaid
flowchart LR
  subgraph app.ts createServices
    L["lateInsights (arrow)"] -->|1 built| I[interview]
    I -->|2 passed into| S[insights]
  end
  REQ[request: coach insights_analyst] --> I
  I -->|3 at call time| L -->|reads const| S
```

## Where it lives in this repo
- [apps/api/src/app.ts](../apps/api/src/app.ts): `lateInsights`, `createInterviewService`, `createInsightsService`
- `withInsights` in [apps/api/src/modules/interview/repo.ts](../apps/api/src/modules/interview/repo.ts) adds `<insights>[…]</insights>` before the user's message

## Gotcha
- If interview ever calls `getSummary` while it's being built (eager warm-up), you get a TDZ `ReferenceError: Cannot access 'insights' before initialization`. Only call it from request handlers.
- A cycle is a smell. If more edges show up, split out a third module (e.g. `usage`) that both depend on.

## Self-quiz
1. Why doesn't `insights.getSummary` throw, even though `insights` is declared after `lateInsights`?
2. What would break if you passed `insights.getSummary` directly?

<details><summary>Answers</summary>

1. The arrow captures the binding, not the value. It's read when the arrow runs at request time, and by then the `const` is initialised.
2. You can't write it: `insights` is in its TDZ at that line, so building the services throws straight away.
</details>
