# 013 Spaced repetition

⭐ Key: **Review a topic just before you would forget it; each success pushes the next review further out, a miss starts the ladder again.**

## What it is
- Memory fades on a curve; each well-timed review flattens it, so gaps can grow.
- **Fixed intervals** here: 1 → 3 → 7 → 21 → 45 days.
- Pass → next step. Miss → back to step 0 (review again in 1 day).

## Why we use it here
- DSA, system design and AI topics from the 34-week roadmap must survive until interviews.
- Mock interview gaps become cards with +1/+3/+7/+21/+45 dates automatically.

## Diagram
```mermaid
stateDiagram-v2
  [*] --> d1: card created
  d1 --> d3: pass
  d3 --> d7: pass
  d7 --> d21: pass
  d21 --> d45: pass
  d45 --> monthly: pass → monthly cumulative pool
  d3 --> d1: miss
  d7 --> d1: miss
  d21 --> d1: miss
  d45 --> d1: miss
  d1 --> d1: miss
```

## Rules in this app
- Steps 3 and 7 snap to the following Sunday review.
- Steps 21 and 45 are flagged "re-solve from blank".
- After 45: monthly pool; first Sunday picks 5 random older topics.
- Pure function, easy to test:
```ts
const STEPS = [1, 3, 7, 21, 45] as const
function next(step: number, passed: boolean) {
  return passed ? { step: step + 1, dueInDays: STEPS[step + 1] ?? null } : { step: 0, dueInDays: STEPS[0] }
}
```

## FSRS later
- FSRS learns per-card difficulty and stability from your review history, so intervals adapt to you.
- Planned behind the same `Scheduler` interface: `FixedIntervalScheduler` now, `ts-fsrs` later. Callers don't change.

## Where it lives in this repo
- `apps/api/src/modules/revision/domain/` scheduler (built, see 040)
- Tables `cards(step, due_on)`, `review_logs(grade)` (built, see 040)

## Gotcha
- Store dates as UTC but decide "due today" in IST, or cards appear a day early/late.
- `review_logs` must be kept from day one; FSRS needs that history.

## Self-quiz
1. A card at the 21-day step is missed. When is it due?
2. Why keep review logs before FSRS exists?

<details><summary>Answers</summary>

1. Tomorrow: step 0, 1 day.
2. FSRS trains on past grades and intervals; without history it starts blind.
</details>
