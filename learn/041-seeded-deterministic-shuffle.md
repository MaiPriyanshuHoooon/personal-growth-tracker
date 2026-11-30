# 041 Seeded deterministic shuffle (FNV-1a + mulberry32)

⭐ Key: **`Math.random()` gives a new pick on every request, so the cumulative list would change on each refresh. Hash `userId|date` to a number and use it to seed a small PRNG: the same user on the same day always gets the same 5 cards, and the next day gets a new set.**

## What it is
- **FNV-1a**: a tiny string hash. Start at `2166136261`; for each char `hash = (hash ^ code) * 16777619` (`Math.imul` keeps it 32-bit). Turns the seed string into a 32-bit state.
- **mulberry32**: a 32-bit PRNG. Each call adds `0x6d2b79f5` to the state and mixes bits, giving a float in `[0, 1)`. Same state → same sequence.
- **Fisher–Yates** shuffle driven by that PRNG, then keep the first card per topic until `limit` (5).

## Why we use it here
- Stable across refreshes, devices and the two Vercel function instances: no stored "today's pick" row needed.
- Reproducible tests: a fixed seed gives a known output.
- Different per user and per day, so the pool still rotates.

## Diagram
```mermaid
flowchart LR
  S["seed = userId|2026-12-06"] --> H[FNV-1a] --> ST[32-bit state]
  ST --> M[mulberry32] --> FY[Fisher–Yates over monthly cards]
  FY --> D[first card per topic, max 5] --> C[cumulative]
```

## Where it lives in this repo
- [`apps/api/src/modules/revision/domain/scheduler.ts`](../apps/api/src/modules/revision/domain/scheduler.ts): `seedToState`, `seededRandom`, `pickCumulative`.
- [`apps/api/src/modules/revision/repo.ts`](../apps/api/src/modules/revision/repo.ts): `getDue` seeds with `` `${userId}|${day}` ``.
- Tests: [`scheduler.test.ts`](../apps/api/src/modules/revision/domain/scheduler.test.ts) "is deterministic for a seed", "varies across seeds", "does not mutate the input".

## Gotcha
- Not cryptographic. Fine for picking review cards, never for tokens or secrets (use `crypto.randomUUID` / `randomBytes`).
- The input order must be stable too (the repo sorts by `dueOn, id`), or the same seed shuffles a different list.

## Self-quiz
1. Why include `userId` in the seed, not just the date?
2. What changes the pick if the seed stays the same?

<details><summary>Answers</summary>

1. Otherwise every user with similar pools gets the same positions picked on a given day; the user part makes each user's sequence independent.
2. Only the input list: adding, removing or reordering monthly cards. That's why the query has a fixed `ORDER BY`.
</details>
