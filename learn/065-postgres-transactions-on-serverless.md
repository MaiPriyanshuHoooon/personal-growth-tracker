# 065 Postgres transactions on serverless: neon-http vs Pool

⭐ Key: **A transaction needs one connection that stays open from `BEGIN` to `COMMIT`. `neon-http` sends each query as its own HTTP request, so it can't do that. We use `drizzle-orm/neon-serverless` with a `Pool` (WebSocket), which can.**

## What it is
- Transaction = several statements that all succeed or all roll back. Postgres tracks it per connection (session).
- `neon-http`: each query is one stateless `fetch`. Fast for single reads, but no session, so `db.transaction()` throws.
- `neon-serverless` `Pool`: a Postgres connection over a WebSocket. It keeps a session, so `BEGIN … COMMIT` works the same as the `pg` driver.

## Why we use it here
- Card review updates `cards` and inserts a `review_logs` row. Without a transaction, a crash between the two leaves a card moved with no log.
- Interview turns and chat replies save the reply and the `agent_runs` row together, so the daily caps ([044](044-daily-usage-caps-in-db.md)) always count spent tokens.
- `cached ??= createDb(url)` reuses one Pool per warm function instance instead of opening one per request.

## Diagram
```mermaid
sequenceDiagram
  participant F as Vercel function
  participant N as Neon
  Note over F,N: neon-http: every query is a separate request
  F->>N: POST UPDATE cards
  F->>N: POST INSERT review_logs (no shared session, no BEGIN)
  Note over F,N: Pool over WebSocket: one session
  F->>N: BEGIN
  F->>N: UPDATE cards
  F->>N: INSERT review_logs
  F->>N: COMMIT (or ROLLBACK on any error)
```

## Where it lives in this repo
- [apps/api/src/db/client.ts](../apps/api/src/db/client.ts): `Pool`, the `error` listener, cached `getDb`
- [apps/api/src/modules/revision/repo.ts](../apps/api/src/modules/revision/repo.ts): `reviewCard` uses `db.transaction`
- [apps/api/src/db/client.test.ts](../apps/api/src/db/client.test.ts): asserts `$client` is a `Pool` with an `error` listener
- Error story: [E034](errors/E034-neon-http-no-transactions.md)

## Gotcha
- Tests use PGlite, which supports transactions, so a driver that can't do them still passes every test. When the test driver differs from prod, check driver-specific features (`.transaction(`, `.batch(`).
- An idle WebSocket can drop. Without `pool.on("error", …)` that drop is an unhandled error that crashes the function.

## Self-quiz
1. Why can't an HTTP-per-query driver run `BEGIN; UPDATE; INSERT; COMMIT`?
2. Why is the Pool cached in a module variable and not created per request?

<details><summary>Answers</summary>

1. Each HTTP request may land on a different connection, and Postgres keeps transaction state per connection, so the `UPDATE` and `INSERT` don't share one transaction.
2. A warm function instance handles many requests. Reusing the Pool skips a new WebSocket handshake each time, which saves latency and Neon connections.
</details>
