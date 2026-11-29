# 020 Canvas animation loop

⭐ Key: **One `requestAnimationFrame` loop moves particles by delta time, caps DPR at 2, and stops entirely when the tab is hidden or the canvas is off screen.**

## What it is
- **`requestAnimationFrame(cb)`**: the browser calls `cb(now)` once before the next paint, synced to the display; it auto-throttles in background tabs.
- **Delta time**: `dt = (now - last) / 1000`; move by `velocity * dt`, so speed is the same on 60 Hz, 120 Hz or a dropped frame. Clamp `dt` (e.g. ≤ 0.05) so a long pause does not teleport particles.
- **Particle system**: a flat array of `{x, y, vx, vy, life}`; each frame update all, draw all, recycle dead ones (no allocation per frame = no GC hiccups).

## Why we use it here
- Scenes (`seasons`: snow, petals, rain, leaves; `cosmos`: starfield parallax, twinkle, shooting star on tick) need thousands of moving dots that DOM nodes cannot do cheaply.
- One `<canvas>` behind the glass: 2D for most, WebGL only for cosmos and aurora.

## Diagram
```mermaid
flowchart TB
  START[Scene mounts after first paint] --> CHK{reduced motion, Save-Data,<br/>low-power, Motion Off?}
  CHK -->|yes| STATIC[Static painting]
  CHK -->|no| LOOP[rAF tick]
  LOOP --> DT[dt = now - last, clamp]
  DT --> UPD[update particles by v*dt]
  UPD --> DRAW[clear + draw]
  DRAW --> LOOP
  VIS[visibilitychange hidden] -->|cancelAnimationFrame| PAUSE[Paused]
  IO[IntersectionObserver not visible] --> PAUSE
  PAUSE -->|visible again, reset last| LOOP
```

## Shape
```ts
const dpr = Math.min(devicePixelRatio, 2);            // cap: 3x phones = 2.25x fewer pixels
canvas.width = w * dpr; canvas.height = h * dpr; ctx.scale(dpr, dpr);
let id = 0, last = 0, onScreen = true;
const tick = (now: number) => {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; }
  ctx.clearRect(0, 0, w, h); /* draw */
  id = requestAnimationFrame(tick);
};
const start = () => { if (!id && onScreen && !document.hidden) { last = performance.now(); id = requestAnimationFrame(tick); } };
const stop = () => { cancelAnimationFrame(id); id = 0; };
document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; onScreen ? start() : stop(); }).observe(canvas);
```
- **~30 fps ambient**: skip draws until `now - lastDraw ≥ 33 ms`; halves GPU work for slow snow you cannot tell apart.
- **Count scales with area**: e.g. `n = (w * h) / 12000`, so phones get fewer particles than a 4K monitor.

## How Scenes will use it
- `seasons`: picks winter/spring/summer/monsoon/autumn from the IST date, one particle preset each.
- `cosmos`: star layers with different speeds = parallax; tick fires a one-shot shooting-star emitter.
- Lazy-loaded after first paint (never blocks LCP); static fallback under the rules above.

## Where it lives in this repo
- Planned: scene canvas under `apps/web/src/` (none yet). Spec: [docs/design.md](../docs/design.md) → Scenes and "Rules that keep scenes fast".

## Gotcha
- Forget the DPR scale and the canvas looks blurry; forget the cap and a 3x phone draws 9x the pixels of 1x.
- After a pause, reset `last` on resume or the first `dt` is huge.

## Self-quiz
1. Why multiply velocity by `dt` instead of moving a fixed amount per frame?
2. Name two signals that should pause the loop.

<details><summary>Answers</summary>

1. Frame rates differ (60/120 Hz, dropped frames); `dt` keeps real-world speed constant.
2. `visibilitychange` with `document.hidden`, and IntersectionObserver reporting the canvas off screen.
</details>
