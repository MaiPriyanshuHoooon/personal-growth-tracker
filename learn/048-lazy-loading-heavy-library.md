# 048 Lazy-loading a heavy library (alphaTab)

⭐ Key: **`@coderline/alphatab` is big, so `TabViewer` loads it with `import()` only after "Open tab viewer" is clicked. A build script copies its fonts to `/alphatab/font/`. `useWorkers: false` and no player keep it inside the existing CSP.**

## What it is
- **Dynamic `import()`**: Vite splits the module into its own chunk and downloads it the first time the code runs, not on page load.
- **Static asset copy**: alphaTab fetches its music font from a URL at runtime. `scripts/copy-alphatab.mjs` copies `node_modules/@coderline/alphatab/dist/font` into `public/alphatab/font` (git-ignored), and Vite serves it as-is.
- **Workers off**: alphaTab normally renders in a Web Worker started from a `blob:` URL. Our CSP has no `worker-src blob:`, so we render on the main thread instead.

## Why we use it here
- Most visits to Guitar are for the timer, tuner or metronome. They shouldn't pay for a tab engine ([032](032-progressive-enhancement-capability-gating.md), same idea).
- The script checks both `apps/web/node_modules` and the root `node_modules`, so it works with npm workspace hoisting.
- Not changing the CSP keeps the security headers tested in `deploy.test.ts` as they are ([016](016-owasp-top10-2025.md)).

## Diagram
```mermaid
sequenceDiagram
  participant U as User
  participant T as TabViewer
  participant V as Vite chunk
  participant S as /alphatab/font/
  U->>T: click "Open tab viewer"
  T->>V: import("@coderline/alphatab")
  V-->>T: AlphaTabApi
  T->>T: new AlphaTabApi(surface, {useWorkers:false, player off})
  T->>S: fetch music font (default-src 'self')
  U->>T: alphaTex or .gp file → tex() / load()
```

## Where it lives in this repo
- [`apps/web/src/guitar/TabViewer.tsx`](../apps/web/src/guitar/TabViewer.tsx): `opened` state, `import()` in an effect, `live` flag, `destroy()` on unmount.
- [`apps/web/scripts/copy-alphatab.mjs`](../apps/web/scripts/copy-alphatab.mjs), run by the `fonts` script in [`apps/web/package.json`](../apps/web/package.json).
- [`TabViewer.test.tsx`](../apps/web/src/guitar/TabViewer.test.tsx): `vi.mock("@coderline/alphatab")`, checks `fontDirectory` starts with `/alphatab/`.
- Debt: [`docs/tech-debt.md`](../docs/tech-debt.md) (manual browser check, main-thread jank).

## Gotcha
- The import can finish after the user has left. The `live` flag stops it from mounting onto a stale or missing element.
- Tests mock the module, so the real render and font load are only checked by hand. Turning on workers or the player later needs `worker-src 'self' blob:` and a soundfont. Change the CSP then, not before.

## Self-quiz
1. Why not `import { AlphaTabApi } from "@coderline/alphatab"` at the top of the file?
2. What breaks if `useWorkers` is left at its default?

<details><summary>Answers</summary>

1. A static import puts alphaTab in the chunk for the Guitar page, so every visit downloads it, even when no tab is opened.
2. alphaTab tries to start a `blob:` worker, and the CSP blocks it because there is no `worker-src blob:`. The tab doesn't render, and the browser logs a CSP violation.
</details>
