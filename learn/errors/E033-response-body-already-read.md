# E033 · Body is unusable: Body has already been read

⭐ Key: **A `Response` body is a stream you can read only once. `expectProblem` had already called `res.json()`, so the extra `await res.text()` threw. Guard it with `if (!res.bodyUsed)`, or call `res.clone()` before the first read.**

## Symptom
16 rows of the chat authz matrix failed. These were the non-owner rows that expect a 4xx:
```text
TypeError: Body is unusable: Body has already been read
```

## Root cause
- The matrix reads every non-owner response body so the request (including any SSE stream) finishes before the DB checks run.
- The 4xx rows had already gone through `expectProblem(res, expected)`, which calls `await res.json()`. Reading the same body a second time is not allowed.

## Fix
Before (reconstructed):
```ts
if (actor !== "owner") {
  await res.text();
  expect(await threadOf(id)).toEqual(before);
```
After:
```ts
if (actor !== "owner") {
  if (!res.bodyUsed) await res.text();
  expect(await threadOf(id)).toEqual(before);
```

## How to spot it next time
- "Body is unusable" or "already been read" means two readers (`json()`, `text()`, `arrayBuffer()`, `body.getReader()`) ran on one `Response`.
- When a helper reads the body for you, either check `res.bodyUsed` before reading it again, or use `res.clone()` if you need the content twice.

## Guarding test
- "chat authz matrix" in [apps/api/src/chat-routes.test.ts](../../apps/api/src/chat-routes.test.ts)

## Self-quiz
1. Why does `res.clone()` fix this, and when does it cost memory?
2. Why read the body at all on rows we expect to fail?

<details><summary>Answers</summary>

1. `clone()` splits the stream in two, so each copy can be read once. Chunks are buffered until both copies have read them, so a big body that one side never reads stays in memory.
2. To finish the request, including a stream, before checking that the DB is unchanged. Otherwise the check could race against work that is still in flight.
</details>
