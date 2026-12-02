# 075 · Instant reload: optimistic auth + stale-while-revalidate

**One line:** show what you had last time *now*, fetch the truth in the background, swap it in if it changed.

## Why reloads felt slow
```mermaid
sequenceDiagram
  participant B as Browser
  participant F as Vercel fn
  participant N as Neon
  B->>F: GET /auth/get-session (cold start)
  F->>N: query
  F-->>B: session  (skeleton until here)
  B->>F: GET /today, /plan, ...
  F-->>B: data       (cards until here)
```
Two serial network round trips (plus a cold function and Neon wake-up) before any real content. The in-memory GET cache dies on every reload.

## What we do now
| Piece | Where | Rule |
|---|---|---|
| Signed-in hint | `AuthGate.tsx`, key `pgt-signed-in` | Hint present → render the app at once; session check runs behind it; "out" → sign-in + forget everything |
| Persisted reads | `lib/api.ts`, keys `pgt-read:<path>` | Allow-listed GETs return the saved body instantly, network refreshes it |
| Refresh signal | `DATA_REFRESHED` event | Fired only if the fresh body differs; AppShell remounts `<main>` once (250 ms debounce) |
| Invalidation | any successful write, `clearApiCache`, sign-out | Saved reads dropped so the next GET goes to the network |
| Preload | `AppShell` `whenIdle(preloadPages)` | All lazy page chunks fetched on idle, so the first visit to a module has no skeleton |

## JS → TS note
`Promise.resolve(new Response(saved))` lets the cached path return the same `Promise<Response>` type as `fetch`, so callers don't change.

## Trade-off
Data can be one load old for ~1 s. Fine for a personal tracker; wrong for money or stock levels.
