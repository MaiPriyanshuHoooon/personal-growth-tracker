# 019 Springs and animation performance

⭐ Key: **Animate only `transform` and `opacity` so the compositor does the work off the main thread; use springs for anything the user touches, and finish each frame inside 16.7 ms.**

## What it is
- **Easing vs spring**: an easing curve (`--ease: cubic-bezier(.32,.72,0,1)`, 280ms) has a fixed duration. A spring is physics: **stiffness** (pull to target, higher = faster/snappier) and **damping** (friction, lower = more bounce). No fixed duration; it settles naturally and can be interrupted mid-flight keeping its velocity.
- **Render pipeline**: style → **layout** (geometry) → **paint** (pixels) → **composite** (stack layers on GPU). Changing `width`/`top` reruns layout + paint; `transform`/`opacity` only re-composite.
- **Frame budget**: 60 fps = 1000/60 = **16.7 ms** per frame for JS + style + layout + paint + composite (really ~10 ms for your JS). Miss it and a frame drops: jank.

## Why we use it here
- Press stretch, tab pill slide, ring fill all feel physical with springs (`snappy`: stiffness 500, damping 35).
- Scenes run behind the UI; the UI must stay smooth on phones, so layout-affecting animation is banned.

## Diagram
```mermaid
flowchart LR
  JS[JS / rAF] --> ST[Style]
  ST --> L[Layout]
  L --> P[Paint]
  P --> C[Composite<br/>GPU]
  W["width, top, margin"] -.triggers.-> L
  BG["background, shadow"] -.triggers.-> P
  TO["transform, opacity"] -.only.-> C
```

## Shape
```ts
export const snappy = { type: "spring", stiffness: 500, damping: 35 } as const;
<motion.button whileTap={{ scale: 0.94 }} transition={snappy} />
```
```ts
// route change with a View Transition (falls back to instant swap)
document.startViewTransition ? document.startViewTransition(() => navigate(to)) : navigate(to);
```
- **View Transitions**: the browser snapshots old and new DOM, then crossfades/morphs them; `view-transition-name: card-42` pairs a list item with its detail view.
- **Reduced motion**: `@media (prefers-reduced-motion: reduce)` or motion/react `useReducedMotion()` → swap movement for opacity fades or none; also honours the in-app Motion setting (Full / Reduced / Off).

## Where it lives in this repo
- Spring preset: [apps/web/src/lib/motion.ts](../apps/web/src/lib/motion.ts).
- `whileTap` + `layoutId` pill: [AppShell.tsx](../apps/web/src/components/AppShell.tsx).
- View Transitions, count-ups, scroll-driven large title: planned ([docs/design.md](../docs/design.md) → Scenes).

## Gotcha
- `layout` animations in motion/react animate size via transform (scale), which can squash text; children may need their own `layout` to counter-scale.
- `will-change: transform` on everything wastes GPU memory; add it only to things about to move.

## Self-quiz
1. What happens to a spring vs a 280ms easing if the user taps again halfway?
2. Why is animating `left` worse than `transform: translateX()`?

<details><summary>Answers</summary>

1. The spring retargets and keeps its current velocity (smooth); the easing restarts or snaps with a velocity jump.
2. `left` reruns layout and paint every frame on the main thread; `translateX` only re-composites on the GPU.
</details>
