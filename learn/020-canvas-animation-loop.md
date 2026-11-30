# 020 Canvas animation loop

⭐ Key: **One `requestAnimationFrame` loop that draws at most ~30 fps, caps DPR at 2, sizes the particle count by viewport area, and stops completely while the tab is hidden.**

## What it is
- **`requestAnimationFrame(cb)`**: the browser calls `cb(now)` once before the next paint, synced to the display (60/120 Hz). Re-schedule inside `cb` to loop.
- **Throttle + delta time**: skip frames until ~33 ms have passed (30 fps), then move by `speed * dt` so speed is the same on any refresh rate. Clamp `dt` so a stall does not teleport particles.
- **Particle pool**: a flat array of `{x, y, z, phase, pick}` in 0..1 units, reused every frame (no allocation per frame = no GC hiccups).

## Why we use it here
- Scenes (seasons snow/petals/rain/leaves, cosmos stars, aurora ribbons, ocean ripples) sit behind the glass as ambient motion. Slow drift looks the same at 30 fps and halves GPU/battery cost.
- A 3x phone at full DPR draws 9x the pixels of 1x; capping at 2 keeps it sharp but cheaper.

## Diagram
```mermaid
flowchart TB
  START["renderer.start()"] --> RS["resize: dpr = min(2, devicePixelRatio)<br/>canvas = w*dpr x h*dpr<br/>parts.length = particleCount(w, h)"]
  RS --> RAF[requestAnimationFrame frame]
  RAF --> GATE{"now - last >= 33 ms - 2?"}
  GATE -->|no| RAF
  GATE -->|yes| DT["dt = min(0.1, elapsed/1000)<br/>every 60 draws: re-read palette tokens"]
  DT --> DRAW["setTransform(dpr) + clearRect + draw(scene)"]
  DRAW --> RAF
  VIS["visibilitychange hidden"] -->|"renderer.stop(): cancelAnimationFrame"| PAUSE[Paused]
  PAUSE -->|"visible: start(), last = performance.now()"| RS
```

## Where it lives in this repo
- [`apps/web/src/scenes/canvasRenderer.ts`](../apps/web/src/scenes/canvasRenderer.ts): `frameMs = 1000 / 30`, `maxDpr = 2`, `frame()` reschedules first then returns early if `elapsed < frameMs - 2`; `start`/`stop` add/remove the `resize` listener; palette comes from `--scene-*` CSS vars (design tokens, never raw colours) via `getComputedStyle`.
- [`apps/web/src/scenes/gating.ts`](../apps/web/src/scenes/gating.ts): `particleCount(w, h) = clamp(round(w*h / 10000), 12, 160)`.
- [`apps/web/src/scenes/SceneLayer.tsx`](../apps/web/src/scenes/SceneLayer.tsx): listens to `visibilitychange`, calls `renderer.stop()` when hidden, `start()` when visible, `stop()` on unmount.
- Tests: [`gating.test.ts`](../apps/web/src/scenes/gating.test.ts) (`particleCases` table, monotonic count), [`SceneLayer.test.tsx`](../apps/web/src/scenes/SceneLayer.test.tsx) ("stops the loop while the tab is hidden and resumes when visible", "never starts when hidden before first paint completes").

## Gotcha
- The `- 2` ms slack in the throttle matters: rAF on 60 Hz fires every ~16.7 ms, so 2 frames = 33.3 ms. Without slack, jitter makes some draws wait for a 3rd frame (20 fps stutter).
- On resume, reset `last = performance.now()` or the first `dt` is huge (clamped to 0.1 here as a second guard).

## Self-quiz
1. Why multiply by `dt` if the loop already throttles to 30 fps?
2. Why is the particle count tied to `w * h` and capped at 160?

<details><summary>Answers</summary>

1. Real gaps between draws still vary (33, 50 ms, a dropped frame). `dt` keeps on-screen speed constant whatever the gap.
2. Density stays the same on a phone and a desktop, and the cap stops a 4K monitor from drawing thousands of particles per frame.
</details>
