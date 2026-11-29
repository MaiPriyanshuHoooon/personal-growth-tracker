# 027 Tenant isolation: scope every query by userId

⭐ Key: **Every query has `eq(table.userId, userId)` in its WHERE, so another user's row simply doesn't exist for you: it returns `null` (404), never 403, and a `parentId` you don't own is rejected (IDOR).**

## What it is
- **Tenant isolation**: each user's data is a private island. The `userId` comes from the session, never from the request body.
- **Scoped queries**: the owner filter goes in the same SQL as the id (`WHERE id = $1 AND user_id = $2`), not in a separate "fetch, then check owner" step that can be forgotten.
- **IDOR** (Insecure Direct Object Reference, OWASP A01 Broken Access Control): guessing or reusing another user's id. Includes **foreign ids in the payload**, like `parentId`, which must be ownership-checked too.

## Why we use it here
- Project hard rule: "Every DB query is scoped by userId. Deny by default."
- `null`/404 instead of 403: a 403 says "this id exists, it's just not yours", which leaks existence and lets someone enumerate ids. "Not found" is the same answer for missing, malformed and foreign ids.
- Children rows (`metric_definitions`) also carry `userId`, so later queries on them can be scoped directly without a join.

## Diagram
```mermaid
flowchart TD
  B[Bob: getTrack bobId, aliceTrackId] --> U{valid uuid?}
  U -->|no| N1[null -> 404]
  U -->|yes| Q["SELECT ... WHERE id = aliceTrackId<br/>AND user_id = 'user-bob'"]
  Q -->|0 rows| N2[null -> 404<br/>same as missing]
  C[Bob: createTrack parentId = aliceTrackId] --> P["assertOwnParent:<br/>WHERE id = parentId AND user_id = bob"]
  P -->|0 rows| E[throw, nothing inserted]
```

## Where it lives in this repo
- [`apps/api/src/modules/tracks/repo.ts`](../apps/api/src/modules/tracks/repo.ts): `and(eq(tracks.id, id), eq(tracks.userId, userId))` on get/update/delete, `assertOwnParent` on create and update, `isUuid` guard returns `null`/`false` early
- [`apps/api/src/modules/tracks/tracks.test.ts`](../apps/api/src/modules/tracks/tracks.test.ts): `describe("tracks repo: cross-user isolation")`, `it.each` over get/update/delete/list for Bob on Alice's track, plus nest and re-parent attacks
- Related: [016 OWASP Top 10](016-owasp-top10-2025.md)

## Gotcha
- `update`/`delete` must be scoped too, not just `select`. An unscoped `UPDATE ... WHERE id = $1` lets Bob rename Alice's track even if `getTrack` is safe. The `it.each` checks all four and that Alice's row is untouched.
- Scoping the row isn't enough when the payload carries other ids. `parentId` pointed at Alice's track would link Bob's data into hers, which is why `assertOwnParent` runs before insert and update.

## Self-quiz
1. Why return `null` for Bob reading Alice's track instead of throwing "forbidden"?
2. Bob's `updateTrack` is correctly scoped to his own track. What can still go wrong?

<details><summary>Answers</summary>

1. "Forbidden" confirms the id exists. `null` gives the same answer as a missing id, so nothing about other users leaks.
2. The patch can carry `parentId: aliceTrackId`. Without the parent ownership check, Bob's track would be attached under Alice's.
</details>
