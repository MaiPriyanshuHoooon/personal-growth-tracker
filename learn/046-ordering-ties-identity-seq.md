# 046 Ordering rows when timestamps tie

⭐ Key: **The user message and the model reply of one turn are saved with the same `now`, so `ORDER BY created_at` can return them in either order. `mock_messages.seq` (`GENERATED ALWAYS AS IDENTITY`) increases with every insert and gives a strict order.**

## What it is
- **Tie**: rows with equal sort keys have no guaranteed order in Postgres. It can change between runs, plans or PGlite and Neon.
- **Identity column**: `seq integer GENERATED ALWAYS AS IDENTITY` is a sequence the DB fills on insert. It always increases and is unique, so it records insert order.
- **Index** `(session_id, seq)` matches the query `WHERE session_id = … ORDER BY seq`.

## Why we use it here
- History order is meaning. Swapping a user turn and a model reply garbles the transcript sent back to the agent ([042](042-stateless-services.md)).
- The injected clock ([031](031-optimistic-ui-and-undo.md)) returns one `now` per turn, so ties happen every turn, and in tests all the time.
- Random UUID ids don't help: they are unique but in no particular order.

## Diagram
```mermaid
flowchart LR
  T[one turn, now = 10:00:00] --> U[INSERT user msg<br/>seq 7]
  T --> M[INSERT model msg<br/>seq 8]
  U & M --> Q[ORDER BY seq<br/>7 then 8, always]
```

## Where it lives in this repo
- [`apps/api/src/db/schema.ts`](../apps/api/src/db/schema.ts): `mockMessages.seq`, `mock_messages_session_id_seq_idx`.
- [`apps/api/src/modules/interview/repo.ts`](../apps/api/src/modules/interview/repo.ts): `messagesOf` orders by `seq`.
- Test: "grows the history in order across turns" in [`interview-routes.test.ts`](../apps/api/src/interview-routes.test.ts).

## Gotcha
- `proposals` still sort by `(created_at, id)`. That order is stable but random within one turn. Fine for cards, but add a `seq` if their order ever matters.
- Sequences can have gaps (rolled-back inserts). Use `seq` only for order, never as a count.

## Self-quiz
1. Why not add a millisecond to the reply's `created_at` instead?
2. Is `seq` safe to show users as "message number"?

<details><summary>Answers</summary>

1. It fakes the data and still breaks when two requests share a millisecond. Insert order belongs to the DB, so let the DB record it.
2. No. It is global across all sessions and can have gaps. Use the row's position in the list.
</details>
