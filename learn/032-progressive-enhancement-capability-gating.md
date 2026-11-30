# 032 Progressive enhancement + capability gating

⭐ Key: **Everyone gets a static CSS painting first; the animated canvas is an extra that only mounts after first paint, and only if the user and device both say yes.**

## What it is
- **Progressive enhancement**: ship the baseline that works everywhere (static gradient scene), then layer richer behaviour on top when it is safe. Never the other way round.
- **Capability gating**: one pure function turns signals into a mode: `prefers-reduced-motion`, the in-app Motion setting, `navigator.connection.saveData`, `navigator.hardwareConcurrency` (CPU cores), `navigator.deviceMemory` (GB, Chromium only).
- **Lazy mount**: `requestIdleCallback` runs the mount when the main thread is free after first paint, so the canvas never competes with LCP. Fallback `setTimeout(…, 1)` for Safari.

## Why we use it here
- Scenes are decoration. A low-end phone, a data-saver user or someone with vestibular issues should get a calm, fast app, not a hot battery.
- Unknown signals (Safari has no `deviceMemory`) mean "don't block": only a known low value gates to static.

## Diagram
```mermaid
flowchart TB
  P[First paint: .scene div with CSS gradient for data-scene / data-season] --> G{"sceneMode(gate)"}
  G -->|"reducedMotion, Motion != full, saveData,<br/>batterySaver, cores <= 4, memory <= 2 GB"| S["static: keep the CSS painting<br/>no canvas, no JS loop"]
  G -->|all clear, or unknown| I["requestIdleCallback (or setTimeout 1)"]
  I --> C["mount canvas, createCanvasRenderer, start()"]
  MQ["matchMedia change / Motion setting change"] --> G
```

## Where it lives in this repo
- [`apps/web/src/scenes/gating.ts`](../apps/web/src/scenes/gating.ts): `SceneGate` type and `sceneMode()`; `undefined` cores/memory pass.
- [`apps/web/src/components/AppShell.tsx`](../apps/web/src/components/AppShell.tsx): `useSceneMode` reads `matchMedia("(prefers-reduced-motion: reduce)")` (and its `change` event) plus navigator hints; `batterySaver` is `false` for now.
- [`apps/web/src/scenes/SceneLayer.tsx`](../apps/web/src/scenes/SceneLayer.tsx): `whenIdle()` with the `setTimeout` fallback; static mode renders `data-testid="scene-static"` and no canvas.
- [`apps/web/src/styles.css`](../apps/web/src/styles.css): `.scene[data-scene=…]` / `[data-season=…]` static paintings from `--scene-*` tokens.
- [`apps/web/index.html`](../apps/web/index.html): pre-paint script applies saved theme/scene from an allow-list before React loads (CSP hash in [`vercel.json`](../vercel.json)).
- Tests: [`gating.test.ts`](../apps/web/src/scenes/gating.test.ts) `modeCases`; [`SceneLayer.test.tsx`](../apps/web/src/scenes/SceneLayer.test.tsx) "defers the … canvas until after first paint", "falls back to setTimeout…", "renders a static … painting".

## Gotcha
- Thresholds are `<=`: 4 cores and 2 GB are static. Many mid phones report 8 cores, so `deviceMemory` is the better low-end signal where present.
- Gating is re-evaluated live: turning on reduced motion mid-session must stop the loop and drop the canvas (tested as "gating turning static").

## Self-quiz
1. Why does `undefined` `deviceMemory` count as "animated" and not "static"?
2. Why `requestIdleCallback` and not mounting the canvas in the first render?

<details><summary>Answers</summary>

1. Safari and Firefox don't expose it at all. Treating missing as low would punish every capable iPhone and Mac; we only gate on a known low value.
2. The first render should paint the real UI fast (LCP). Idle callback waits until the browser has spare time, so the decoration never delays content.
</details>
