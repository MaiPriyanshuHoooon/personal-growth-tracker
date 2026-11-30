# 060 All-or-nothing approvals

⭐ Key: **Check that the user owns every target before claiming the proposal. If one `taskId` in a reschedule is foreign or missing, return 404: nothing moves and the proposal stays `pending`.**

## What it is
- `decide`: load the proposal scoped by `userId` → `canApply` (reschedule → `tasks.ownsAll(userId, ids)`) → claim with `UPDATE … WHERE status='pending' RETURNING` → apply.
- `ownsAll` removes duplicate ids, rejects non-UUIDs, and counts the user's rows. It returns true only if the count equals the number of ids.
- Each agent's proposals pass through an allowlist (`COACH_TOOLS[agent]`: one tool, one kind, one Zod schema). Anything else is dropped and counted in `dropped`.

## Why we use it here
- A model can make up a `taskId` or slip in another user's id through prompt injection. A partial reschedule would quietly mix good moves with bad ones.
- 404, not 403, so nobody can probe whether a foreign id exists ([027](027-tenant-isolation-userid-scoping.md)).
- The claim stays the only race guard ([043](043-proposals-approve-reject.md)). Validating before claiming means a refused approval doesn't burn the proposal.

## Diagram
```mermaid
flowchart TD
  P[approve id] --> F{proposal of userId?}
  F -- no --> N404[404]
  F -- yes --> O{reschedule: ownsAll taskIds?}
  O -- no --> N404b["404, still pending, 0 moves"]
  O -- yes --> C{claim pending → approved}
  C -- 0 rows --> E409[409]
  C -- 1 row --> AP[apply via tasks/index.ts]
```

## Where it lives in this repo
- [apps/api/src/modules/interview/repo.ts](../apps/api/src/modules/interview/repo.ts): `COACH_TOOLS`, `validCoachProposals`, `canApply`, `decide`, `applyApproved`
- [apps/api/src/modules/tasks/repo.ts](../apps/api/src/modules/tasks/repo.ts): `ownsAll`
- Test: "reschedule including %s returns 404 and moves nothing" in [apps/api/src/coach-routes.test.ts](../apps/api/src/coach-routes.test.ts)

## Gotcha
- The check and the moves aren't in one transaction. A task deleted between `ownsAll` and `moveTask` breaks "all", and a throw halfway through leaves the proposal `approved` with only some moves done. If that ever happens, put the claim and the apply in one transaction.
- `insights_analyst` has no tool. `allowed` is `undefined`, so every raw proposal it sends is dropped.

## Self-quiz
1. Reschedule moves `[mine, theirs]`. What status, what happens to `mine`, and what happens to the proposal?
2. Why remove duplicates before comparing the counts in `ownsAll`?

<details><summary>Answers</summary>

1. 404. `mine` doesn't move, and the proposal stays `pending`, so it can still be rejected.
2. `[a, a]` gives back 1 row. Without removing duplicates, 1 ≠ 2 would refuse a valid proposal, so the comparison has to use unique ids.
</details>
