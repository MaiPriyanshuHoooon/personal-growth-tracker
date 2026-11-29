# E012 · Nested API paths 404 on Vercel

⭐ Key: **Outside Next.js, `api/[[...route]].ts` matches only one segment. Use `api/index.ts` plus a `vercel.json` rewrite `/api/(.+)` → `/api`.**

## Symptom
`/api/healthz` worked, but `/api/cron/daily` returned Vercel's own plain-text 404, not our `application/problem+json`:
```text
$ curl -si https://mypersonalgrowth.vercel.app/api/cron/daily
404 text/plain; charset=utf-8
The page could not be found
NOT_FOUND

The page could not be found

NOT_FOUND
```

## Root cause
- Catch-all filenames like `[[...route]].ts` are a Next.js routing feature. Plain Vercel functions don't fully support them.
- Outside Next.js, `api/[[...route]].ts` matched `/api/healthz` (one segment) but not `/api/cron/daily` (two segments).
- So Vercel never ran the function for nested paths and answered with its own 404.

```mermaid
flowchart LR
  R1["/api/healthz"] --> C["api/[[...route]].ts"] --> H[Hono -> 200]
  R2["/api/cron/daily"] -.->|no match, 2 segments| V[Vercel NOT_FOUND text/plain]
  R3["/api/cron/daily"] -->|rewrite /api/(.+) -> /api| I["api/index.ts"] -->|original URL kept| H2["Hono basePath('/api') -> route"]
```

## Fix
Before: function file `api/[[...route]].ts`, no API rewrite.

After: rename to [`api/index.ts`](../../api/index.ts) and add the API rewrite **before** the SPA rewrite in [`vercel.json`](../../vercel.json):
```json
"rewrites": [
  { "source": "/api/(.+)", "destination": "/api" },
  { "source": "/((?!api(?:/|$))(?!.*\\.[^/]+$).*)", "destination": "/index.html" }
]
```
- A rewrite keeps the original request URL, so the function still sees `/api/cron/daily` and Hono's `basePath("/api")` routes it.
- Rewrites are checked in order. API first means `/api/*` never reaches the SPA catch-all, even if its negative lookahead breaks later.

## How to spot it next time
- `content-type: text/plain` 404 with body `NOT_FOUND` = Vercel never reached the function. Our 404s are `application/problem+json`.
- One-segment API paths work, deeper ones don't = routing at the platform, not in Hono.

## Guarding test
[`deploy.test.ts`](../../deploy.test.ts), `describe("vercel.json API rewrite")`:
- `it.each` checks the rewrite to `/api` matches `/api/healthz`, `/api/cron/daily`, `/api/a/b/c`
- and does not match `/api`, `/today`, `/apix/y`
- `describe("vercel.json SPA rewrite")` checks `/api/*` paths never go to `/index.html`

## Self-quiz
1. How can you tell from the response alone that the function never ran?
2. Why does Hono still route correctly after rewriting everything to `/api`?

<details><summary>Answers</summary>

1. The 404 is Vercel's plain-text `NOT_FOUND`, not our `application/problem+json` body.
2. A rewrite doesn't change the URL the function receives. Hono sees `/api/cron/daily` and matches it under `basePath("/api")`.
</details>
