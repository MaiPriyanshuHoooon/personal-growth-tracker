# 021 Serverless functions on Vercel

⭐ Key: **A serverless function is code that Vercel starts when a request comes in and may stop afterwards. Nothing runs between requests, so jobs run in the request or on a cron, never in a background loop.**

## What it is
- **Server vs function**: a server is a process that runs all the time (Oracle VM, `node server.js`). A function is a handler (`Request -> Response`). Vercel starts an instance when needed, scales it up and down, and you never manage the machine.
- **Cold start**: the first request after a quiet spell boots a fresh instance (load the bundle, run top-level code), which adds roughly 100 ms to 1 s. Later requests reuse the warm instance. **Fluid compute** (on by default) lets one instance serve many requests at once and reuses it across requests, so there are fewer cold starts and you pay for active CPU, not time spent waiting on I/O.
- **Limits on Hobby**: max duration is **300 s** per invocation, crons run **once a day** (they can fire any time within the scheduled hour), and the plan is for personal, non-commercial use only.

## Why we use it here
- ₹0 with no card: static PWA plus the Hono API on one `*.vercel.app` domain, so there is no CORS and passkeys bind to one stable origin.
- The `sin1` region (Singapore) sits next to the Neon DB (AWS ap-southeast-1). Each query is about 1 ms away, not about 200 ms across to the US default `iad1`.
- **Preview deployments**: each git push to a non-main branch gets its own URL to test. A push to `main` goes to production.

## Diagram
```mermaid
flowchart LR
  B[Browser] -->|/today| CDN[Vercel edge CDN<br/>vercel.json headers]
  CDN -->|no file + not /api: rewrite| IDX[index.html<br/>SPA router]
  CDN -->|/assets/x.js exists| ST[static file]
  CDN -->|/api/*| FN["api/[[...route]].ts<br/>Node, Fluid, sin1"]
  FN -->|"handle(vercelApp)"| H[Hono app<br/>basePath /api]
  H --> DB[(Neon sin)]
  CR[Vercel Cron<br/>35 18 * * * UTC = 00:05 IST] -->|Authorization: Bearer CRON_SECRET| FN
```

## Pieces
- **`handle()` adapter** (`hono/vercel`): wraps the Hono app as the Web-standard `(Request) => Response` handler that Vercel calls. The same `createApp()` runs in tests through `app.request()`.
- **`[[...route]]`** is an optional catch-all, so one function serves `/api` and every `/api/...` path. That is why the app uses `basePath("/api")`.
- **Rewrites (SPA fallback)**: real files are served first. Any other path that is not `/api` and has no file extension goes to `/index.html`, and React Router handles it from there.
- **Headers**: `vercel.json` adds HSTS, CSP (a sha256 hash allows the one inline theme script), `nosniff`, `X-Frame-Options: DENY` and Permissions-Policy (mic is allowed only for the tuner) to every response. Hono's `secureHeaders` covers the API responses as well.
- **Crons**: Vercel sends a GET to `/api/cron/daily` with `Authorization: Bearer $CRON_SECRET`, and the route rejects anything else with a 401.

## Where it lives in this repo
- [vercel.json](../vercel.json): region, build, rewrites, headers, crons
- [api/[[...route]].ts](../api/[[...route]].ts): the function entry
- [apps/api/src/vercel.ts](../apps/api/src/vercel.ts) and [apps/api/src/app.ts](../apps/api/src/app.ts): `createApp("/api")` and the cron route
- [apps/api/src/vercel.test.ts](../apps/api/src/vercel.test.ts) and [deploy.test.ts](../deploy.test.ts): tests for the routes and the config

## Gotcha
- No in-memory state: rate limits, sessions and queues held in module variables vanish when an instance stops, and they are not shared between instances. Keep them in Postgres.
- Cron auth: if `CRON_SECRET` is unset, a check like `"Bearer " + undefined` turns into the string `"Bearer undefined"`, which anyone can send. Fail closed when the secret is missing.

## Self-quiz
1. Why can't we keep the pg-boss worker on Vercel?
2. Why do `/today` and `/assets/app.js` behave differently?

<details><summary>Answers</summary>

1. Functions only run while handling a request (max 300 s). A long-running polling loop has nowhere to live, so handlers run inline and the daily work runs on Vercel Cron.
2. `/assets/app.js` is a real file, so it is served directly. `/today` has no file, so the rewrite sends it to `index.html` and the SPA router renders the page.
</details>
