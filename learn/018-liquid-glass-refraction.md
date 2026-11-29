# 018 Liquid Glass refraction on the web

⭐ Key: **Liquid Glass = blur + an SVG displacement filter that bends the backdrop at the edges (Chromium only), a rim light, a pointer-tracked specular highlight, and spring morphs; every other browser gets plain blur and still looks right.**

## What it is
- **Refraction**: `feTurbulence` makes a noise map; `feDisplacementMap` shifts each backdrop pixel by that map, so content behind the edge looks bent like through thick glass. Applied via `backdrop-filter: url(#lg-refract)`.
- **Rim + specular**: an inset 1px `--lg-rim` top line (edge catches light) and a radial-gradient highlight positioned by CSS vars `--lg-x` / `--lg-y` from the pointer.
- **Morph, not cut**: the active-tab pill uses a shared `layoutId`, so motion/react springs it from the old tab to the new one instead of jumping.

## Why we use it here
- Apple's newest material for floating chrome (tab bar, sidebar, toolbar, buttons, sheets). Content cards keep the calmer glass from [017](017-glass-materials-backdrop-filter.md).
- Feature-detected layers: Chromium gets the full effect, Safari/Firefox get blur + saturate; nothing breaks.

## Diagram
```mermaid
flowchart TB
  B[Backdrop pixels] --> BL["blur(--lg-blur) saturate(--lg-saturate)"]
  BL --> D{Chromium?<br/>url() in backdrop-filter}
  D -->|yes| R[feTurbulence + feDisplacementMap<br/>bent edges]
  D -->|no: Safari/Firefox| P[blur + saturate only]
  R & P --> T[--lg-tint accent wash]
  T --> RIM[Rim light --lg-rim]
  PM[pointermove] -->|rAF throttle| V["--lg-x, --lg-y"] --> SP[Specular radial gradient]
  RIM & SP --> SH[Depth shadow --lg-shadow]
```

## Shape
```html
<svg width="0" height="0" aria-hidden="true"><filter id="lg-refract">
  <feTurbulence type="fractalNoise" baseFrequency="0.01" numOctaves="2" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="18" xChannelSelector="R" yChannelSelector="G"/>
</filter></svg>
```
```css
.liquid { backdrop-filter: blur(var(--lg-blur)) saturate(var(--lg-saturate));
  box-shadow: inset 0 1px 0 var(--lg-rim), var(--lg-shadow);
  background: radial-gradient(circle at var(--lg-x,20%) var(--lg-y,0%), var(--lg-specular), transparent 60%), var(--lg-tint); }
```
```ts
let queued = false;
el.addEventListener("pointermove", (e) => {
  if (queued) return; queued = true;
  requestAnimationFrame(() => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--lg-x", `${e.clientX - r.left}px`);
    el.style.setProperty("--lg-y", `${e.clientY - r.top}px`);
    queued = false;
  });
});
```
- Chromium path: a JS check (e.g. `navigator.userAgentData` / a test element) adds a class that appends `url(#lg-refract)`. `CSS.supports` may report true for `url()` in Safari without rendering it, so do not trust it alone.
- Phones: device tilt drives the specular when allowed, else a static top-left sheen.

## Where it lives in this repo
- `layoutId="active-tab"` spring pill: [AppShell.tsx](../apps/web/src/components/AppShell.tsx), spring in [lib/motion.ts](../apps/web/src/lib/motion.ts).
- `--lg-*` tokens specified in [tokens.test.ts](../packages/design-tokens/src/tokens.test.ts). `.liquid` / `<LiquidGlass>` and the SVG filter: planned.
- Spec: [docs/design.md](../docs/design.md) → Liquid Glass.

## Gotcha
- The displacement filter is expensive: only on small floating elements, never full-screen, and only while visible.
- `prefers-reduced-transparency` → solid; `prefers-reduced-motion` → no specular tracking, no press stretch.

## Self-quiz
1. What do `feTurbulence` and `feDisplacementMap` each do?
2. Why throttle `pointermove` with rAF instead of writing vars on every event?

<details><summary>Answers</summary>

1. Turbulence generates a noise image; DisplacementMap uses its channels to shift backdrop pixels, faking refraction.
2. Pointer events can fire faster than frames; one style write per frame avoids wasted style recalcs and jank.
</details>
