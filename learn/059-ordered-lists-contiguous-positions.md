# 059 Ordered lists with contiguous positions (Kanban)

⭐ Key: **Each column keeps `position` as 0..n-1 with no gaps. To move a card: load its new column without it, splice it in at the clamped target, then renumber that column, and also the old column if the stage changed.**

## What it is
- `position` is an integer per `(userId, stage)`. Create appends at `count` (the end of its column).
- Move: `siblings = idsInStage(stage, excludeId)`, `target = min(position ?? len, len)`, `writePositions(siblings.toSpliced(target, 0, id))`.
- Changing column renumbers the old column too, so it closes the gap.

## Why we use it here
- Positions with no gaps make "position 0 = top" true and keep the tests simple (`position: 0` after approve).
- Clamping means `position: 999` just lands at the end with no 400 needed. The client never has to know the column length.
- The web sorts each column with `byPosition` and doesn't compute any ordering itself (view only).

## Diagram
```mermaid
flowchart LR
  subgraph Before
    A0["applied: A0 B1 C2"] 
    S0["screen: X0 Y1"]
  end
  M["PATCH B {stage: screen, position: 1}"]
  subgraph After
    A1["applied: A0 C1 (renumbered)"]
    S1["screen: X0 B1 Y2 (spliced)"]
  end
  Before --> M --> After
```

## Where it lives in this repo
- [apps/api/src/modules/career/repo.ts](../apps/api/src/modules/career/repo.ts): `idsInStage`, `writePositions`, `updateApplication`
- [apps/api/src/career-routes.test.ts](../apps/api/src/career-routes.test.ts)
- [apps/web/src/career/CareerBoard.tsx](../apps/web/src/career/CareerBoard.tsx): columns, keyboard "Move to…" menu

## Gotcha
- `deleteApplication` doesn't renumber, so a gap is left. The next create uses `count` and can reuse a position that's already taken (0, 2 → new card at 2). `idsInStage` breaks ties by `createdAt`, but `listApplications` sorts by position only. Renumber on delete, or create at `max + 1`.
- `writePositions` runs one `UPDATE` per card with no transaction. That's fine for short columns, but two moves at once can interleave. Wrap it in a transaction or use a batched update ([036](036-batched-update-from-values.md)) if columns get long.

## Self-quiz
1. Screen holds `[X, Y]`. You PATCH B into screen with no `position`. Where does it land?
2. Why exclude the moved card when loading its target column?

<details><summary>Answers</summary>

1. At the end: `target = siblings.length = 2`, so the column is `[X, Y, B]`.
2. When it moves inside the same column it would otherwise appear twice. Leaving it out lets the splice put it in exactly once at the new index.
</details>
