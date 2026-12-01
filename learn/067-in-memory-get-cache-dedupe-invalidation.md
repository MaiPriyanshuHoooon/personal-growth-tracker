# 067 In-memory GET cache: promise dedupe + invalidation groups

⭐ Key: **The web client caches the `Promise<Response>` of each GET path for 30 s, so callers at the same time share one fetch. Any write clears its own segment, and `today`/`tasks`/`plan` clear together because they show the same tasks.**

## What it is
- `cache: Map<path, { at, response: Promise<Response> }>`. Storing the promise (not the data) means a second caller that arrives while the first fetch is still running gets the same request. That's dedupe.
- Every caller gets `response.clone()`, because a `Response` body can be read only once ([E033](errors/E033-response-body-already-read.md)).
- Non-GET: `invalidate(path)` before sending and again in `.finally`. The segment is the first path part (`/tasks/1/complete` → `tasks`). If it's in `LINKED`, the whole group goes.

## Why we use it here
- Kept-mounted pages ([068](068-history-routing-kept-mounted-lazy-pages.md)) and widgets ask for the same `/today` at once. One fetch per path saves Vercel invocations and Neon compute.
- Switching tabs within 30 s is instant, with no loading flicker.
- Failed responses (`!ok` or network error) are dropped right away, so an error is never cached.

## Diagram
```mermaid
flowchart TD
  G["GET /today"] --> H{"in cache and < 30 s?"}
  H -->|yes| CL["hit.response → clone()"]
  H -->|no| F["fetch → store promise"] --> OK{ok?}
  OK -->|no| D[drop entry]
  OK -->|yes| CL
  W["POST /tasks/1/complete"] --> I["invalidate segment 'tasks'"]
  I --> L{"in LINKED?"}
  L -->|yes| X["delete today + tasks + plan entries"]
  L -->|no| Y[delete that segment only]
```

## Where it lives in this repo
- [apps/web/src/lib/api.ts](../apps/web/src/lib/api.ts): `request`, `invalidate`, `LINKED`, `clearApiCache`
- [apps/web/src/lib/api.test.ts](../apps/web/src/lib/api.test.ts): "GET cache" (one fetch in 30 s, shared in-flight fetch, refetch after 30 s, linked clearing, never caches non-GET)

## Gotcha
- Why invalidate twice? Before: a GET during the write won't reuse old data. After: a GET that started mid-write may have cached the old state, so it's cleared again.
- `drop` checks `cache.get(path) === entry` so a late failure doesn't delete a newer entry. A new endpoint whose data overlaps tasks needs adding to `LINKED`, or it shows stale data for up to 30 s.

## Self-quiz
1. Two components call `getToday()` in the same render. How many network requests go out?
2. Why cache the promise and not the parsed JSON?

<details><summary>Answers</summary>

1. One. The first call stores the pending promise, and the second finds it and gets a clone of the same response.
2. The JSON exists only after the fetch finishes. Caching the promise covers the in-flight window too, which is where duplicate requests come from.
</details>
