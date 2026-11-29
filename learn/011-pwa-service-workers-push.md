# 011 PWA, service workers, push

⭐ Key: **A PWA is a website that installs like an app; its service worker caches the app shell for offline use and receives push messages.**

## What it is
- **Manifest**: JSON with name, icons, colours and `display: standalone`, so it installs to the home screen.
- **Service worker**: a background script between the page and the network: caches files, answers fetches offline, handles `push` events.
- **Web Push**: server signs a message with VAPID keys → browser's push service → service worker shows a notification.

## Why we use it here
- One codebase for phone and desktop, no app stores, ₹0.
- Offline ticks: saved locally (Dexie / IndexedDB) and synced later.
- Reminders: daily nudge, reviews due, streak at risk.

## Diagram
```mermaid
sequenceDiagram
  participant P as Page
  participant SW as Service worker
  participant Q as Dexie queue
  participant API as API
  participant PS as Push service (Apple/Google)
  P->>SW: fetch /today (offline)
  SW-->>P: cached shell
  P->>Q: tick saved locally
  Note over P,Q: on app open / "online" event
  Q->>API: flush queued ticks
  API->>PS: web-push (VAPID signed)
  PS->>SW: push event
  SW->>SW: showNotification("6 cards due")
```

## iOS rules
- Push on iPhone works **only after "Add to Home Screen"** (iOS 16.4+), and permission must be asked from a tap, not on page load.
- **No Background Sync on iOS**: the queue cannot flush in the background. We flush when the app opens or the `online` event fires.
- Telegram bot is the reliable fallback for reminders.

## Where it lives in this repo
- `apps/web/` with `vite-plugin-pwa` (Workbox) config and Dexie offline queue (planned)
- Push sending via `web-push` in the api worker (planned)

## Gotcha
- A stale service worker can serve old code; ship an "update available, reload" prompt.
- Service workers only run on HTTPS (or localhost), another reason for Caddy + DuckDNS.

## Self-quiz
1. Why can't an iPhone user get push from a normal Safari tab?
2. How do queued offline ticks reach the server on iOS?

<details><summary>Answers</summary>

1. iOS only allows Web Push for web apps added to the home screen (16.4+).
2. Flushed by the page when the app opens or comes back online; iOS has no Background Sync.
</details>
