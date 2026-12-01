# 068 History API routing + kept-mounted pages + React.lazy

⭐ Key: **No router library. The URL path is React state: `pushState` on click, `popstate` on Back. Each page mounts on its first visit, then stays mounted and only toggles `hidden`, so scroll, form input and fetched data survive tab switches. Heavy pages load as their own chunks with `React.lazy`.**

## What it is
- `readPath()` reads `location.pathname`, trims a trailing `/`, and `replaceState`s unknown paths to `/`. `navigate(next)` = `history.pushState` + `setPath`. A `popstate` listener calls `setPath(readPath())` for Back/Forward.
- `Kept`: renders nothing until `active` is true once (`seen`), then always renders `<div hidden={!active}>`. React keeps the subtree and its state alive.
- `lazy(() => import("./PlanPage").then(m => ({ default: m.PlanPage })))` + `<Suspense>` with a skeleton. The chunk downloads only when that page first shows.

## Why we use it here
- 4 destinations and a few sub-paths. A router library is extra weight for a `Set` of 8 known paths.
- Real `<a href>` links: Cmd/Ctrl/middle-click skip `preventDefault`, so "open in new tab" still works. The Vercel SPA rewrite serves `index.html` for deep links like `/learn/topics`.
- A small first bundle: Today loads eagerly, everything else on demand.

## Diagram
```mermaid
flowchart LR
  C[nav click] -->|pushState| P[path state]
  B[Back button] -->|popstate → readPath| P
  P --> PG{pageOf path}
  PG --> K1["Kept Today: visible"]
  PG --> K2["Kept Learn: hidden, still mounted"]
  PG --> K3["Kept Studio: never visited → null"]
  K2 --> L["Suspense → lazy chunk"]
```

## Where it lives in this repo
- [apps/web/src/components/AppShell.tsx](../apps/web/src/components/AppShell.tsx): `readPath`, `navigate`, `Kept`, `Lazy`, the `lazy()` imports
- [apps/web/src/styles.css](../apps/web/src/styles.css): `.page[hidden], .stack[hidden] { display: none; }`
- [apps/web/src/components/AppShell.test.tsx](../apps/web/src/components/AppShell.test.tsx)

## Gotcha
- The `hidden` attribute is just the browser's default `display: none`. `.page { display: grid }` overrides it and the "hidden" page still shows. So the CSS needs `[hidden] { display: none }`.
- Kept pages keep running. Timers, the canvas loop or polling inside a hidden page must stop on their own (e.g. on `visibilitychange`), or they burn CPU off-screen.

## Self-quiz
1. Why does `Kept` start with `seen = active` and not always mount?
2. What makes browser Back work without a router?

<details><summary>Answers</summary>

1. Mounting every page at startup would download every lazy chunk and fire every page's fetches. Mount on first visit, keep after that.
2. `pushState` adds a history entry. Back fires `popstate`, and the listener reads the new `location.pathname` into state.
</details>
