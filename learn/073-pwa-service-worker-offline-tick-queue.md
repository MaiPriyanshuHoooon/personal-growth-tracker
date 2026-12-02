# 073 PWA: service-worker read cache + offline tick queue

⭐ Key: **Reads and writes are handled separately. `sw.js` serves an allow-list of `GET /api` reads network-first, falling back to cache, so Today still opens offline. Ticks made offline go into a `localStorage` queue (`pgt-tick-queue`), and `startTickSync` replays it on start and on every `online` event.**

## What it is
- **Service worker** (`apps/web/public/sw.js`, registered only in PROD): `strategyFor(url, method)` picks one of four strategies:
  - hashed `/assets/*` → cache-first
  - allow-listed API reads (`today|tasks|plan|revision/due|tracks|insights/summary`) → network-first into cache `pgt-api`
  - SPA routes → navigation (network, falling back to the cached `/index.html`)
  - everything else (non-GET, auth, chat, other origins, `/sw.js`) → network-only, never cached
- **Tick queue** (`src/lib/api.ts`): `tick()` queues when `navigator.onLine === false` or when `fetch` throws. The queue holds one entry per task id (the last action wins) and is validated with Zod on read, so corrupt storage becomes `[]`.
- **Flush:** `flushTickQueue` replays the queue in order and stops at the first network error or 4xx/5xx it can retry. 404 and 500 are "settled", meaning they're dropped so they don't block the queue forever. It removes only the entries it sent (matched by `id` + `at`), then calls `notifyTasksChanged()`. A shared `flushing` promise means two calls never send twice.

## Why we use it here
- Ticking a task on the train is the main mobile action. Losing it, or showing an error, would be worse than syncing it later.
- Only safe, user-scoped reads are cached. Auth, chat and writes always go to the network.
- A shell cache alone would open the app but show empty data. The read cache shows the last known Today.

## Diagram
```mermaid
sequenceDiagram
  participant UI as TodayPage
  participant A as api.ts tick()
  participant Q as localStorage pgt-tick-queue
  participant SW as sw.js
  participant S as API
  UI->>A: completeTask(id)
  alt offline or fetch throws
    A->>Q: queueTick(id, "complete")
  else online
    A->>S: POST /tasks/id/complete
  end
  Note over A,Q: later: app start or window "online"
  A->>Q: readTickQueue()
  A->>S: replay in order, stop on first failure
  A->>Q: remove sent entries, notifyTasksChanged
  UI->>SW: GET /api/today
  SW->>S: network first
  SW-->>UI: cached copy if network down
```

## Install the app
- **Chrome / Edge (desktop or Android):** open the site, click the install icon at the right of the address bar (or menu → "Install app" / "Add to Home screen").
- **iPhone / iPad (Safari):** Share button → "Add to Home Screen" → Add. iOS has no install prompt, so this is the only way.
- It opens standalone, with no browser bar, using `manifest.webmanifest`. The service worker only exists on the deployed build, not on `npm run dev`.

## Where it lives in this repo
- [apps/web/public/sw.js](../apps/web/public/sw.js): the worker (plain JS, no build step)
- [apps/web/src/lib/sw-routes.ts](../apps/web/src/lib/sw-routes.ts): `strategyFor`, `API_READ_PATTERN` and `API_CACHE_NAME`, typed and unit-tested
- [apps/web/src/lib/sw-register.ts](../apps/web/src/lib/sw-register.ts): registers only when `env.PROD`
- [apps/web/src/lib/api.ts](../apps/web/src/lib/api.ts): `queueTick`, `flushTickQueue`, `startTickSync`. `signOut` clears the queue and the `pgt-api` cache
- [apps/web/src/main.tsx](../apps/web/src/main.tsx): calls `startTickSync()`
- Tests: [sw-routes.test.ts](../apps/web/src/lib/sw-routes.test.ts), [api.test.ts](../apps/web/src/lib/api.test.ts) (flush table, concurrent flush, `online` events), [deploy.test.ts](../deploy.test.ts) (runs `sw.js` with fake caches, checks it mirrors `API_READ_PATTERN` and the cache name, and checks `/sw.js` is `no-cache`)

## Gotcha
- `sw.js` can't import TS, so its regex and cache name are copies of `sw-routes.ts`. `deploy.test.ts` fails if they drift apart.
- Cached API responses belong to the signed-in user. On sign-out they must be deleted (along with the queue), or the next person on that device would see them offline.

## Self-quiz
1. Why does the flush treat 404 and 500 as settled, but stop on a network error?
2. Why is `GET /api/auth/get-session` network-only?

<details><summary>Answers</summary>

1. A network error means we're still offline, so stop and retry later. A 404 (task deleted) or 500 will fail again on every retry, and keeping it would block every tick queued behind it.
2. Session state must be live. A cached "signed in" reply would show a signed-out or revoked user as signed in, offline or after sign-out.
</details>
