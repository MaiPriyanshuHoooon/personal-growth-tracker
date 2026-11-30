# E032 · Flaky card order: random uuid as the tie-break

⭐ Key: **Cards from one proposal share a `dueOn`, so `ORDER BY due_on, id` sorted them by a random UUID and the test failed about half the time. Order by `created_at` and then `id`, and insert the cards one at a time so they keep the order they were proposed in.**

## Symptom
Shape of the failure (the card texts are illustrative):
```text
AssertionError: expected [ [ 'Q2', 'A2' ], [ 'Q1', 'A1' ] ] to deeply equal [ [ 'Q1', 'A1' ], [ 'Q2', 'A2' ] ]
```
It failed about 50% of the time when the same suite was rerun with no changes.

## Root cause
- `listCards` sorted `asc(dueOn), asc(id)`. All approved cards are due the same day, so the order came down to `id`, a random `uuid`.
- A single multi-row insert gives every row the same `defaultNow()`, so `created_at` alone can't separate them either.

## Fix
Before (reconstructed):
```ts
.orderBy(asc(cards.dueOn), asc(cards.id));
await db.insert(cards).values(parsed.map((input) => ({ ...input, userId, ...scheduleNew(today) }))).returning();
```
After:
```ts
.orderBy(asc(cards.dueOn), asc(cards.createdAt), asc(cards.id));
for (const input of parsed) {
  const [row] = await db.insert(cards).values({ ...input, userId, ...scheduleNew(istToday(clock)) }).returning();
  rows.push(row!);
}
```

## How to spot it next time
- A test that's red only sometimes plus `ORDER BY … id` on UUIDs is a strong hint. Rerun it 10 times before you call it fixed.
- Every `orderBy` needs a final key that is unique and increases in insert order. Microsecond `created_at` ties can still happen, and the sturdy fix is an identity `seq` ([046](../046-ordering-ties-identity-seq.md)).

## Guarding test
- "cards create new active cards with source agent" (revision_coach approval) in [apps/api/src/coach-routes.test.ts](../../apps/api/src/coach-routes.test.ts)

## Self-quiz
1. Why didn't adding `created_at` alone fix a multi-row insert?
2. What's the most robust tie-break for insert order?

<details><summary>Answers</summary>

1. `now()` is fixed for the whole statement or transaction, so every row in one `INSERT … VALUES (…), (…)` gets the same timestamp.
2. A `GENERATED ALWAYS AS IDENTITY` sequence column: it's unique and increases with every insert.
</details>
