# 071 WebGL full-screen shader scenes + a Canvas-2D fallback

⭐ Key: **Each scene is one big triangle covering the screen, with a fragment shader that works out the colour of every pixel from `uTime`, `uResolution` and `uDensity`. `sceneMode` picks full, reduced (density 0.4, speed 0.5, 24 fps) or still. "Reduced" now means a calmer moving world. It used to switch the scene off.**

## What it is
- Vertex shader: `gl_Position = vec4(p, 0, 1)` over 3 vertices `[-1,-1, 3,-1, -1,3]`. One triangle bigger than the screen covers every pixel, with no diagonal seam like a two-triangle quad has. All the drawing happens in the fragment shader, which runs once per pixel.
- Uniforms set every frame: `uTime` (scene clock in seconds), `uResolution` (canvas px), `uDensity` (how many flakes, leaves or stars spawn), `uSpeed` (0 on still frames, so lightning is skipped), `uTint` (the room colour, read from `--tint` every 90 frames).
- Each world is a lazy chunk (`import("./worlds/ocean")`) that exports `fragmentSource`. `calm` loads nothing. If WebGL is missing, or the context is lost, `fallback2d.ts` paints the same palette with Canvas 2D: a gradient sky, ridges, waves or ribbons, and seeded particles.

## Why we use it here
- GPU work with no dependencies and no images: a realistic sea or snowfall costs a few KB of GLSL.
- Cheap by design: rendered at `min(dpr, 1) × 0.6` and stretched by CSS, capped at 30/24 fps, paused on `visibilitychange`, and `loseContext()` on dispose.
- The old bug: `gating.ts` returned `static` for any motion setting that wasn't `full`, so "Reduced" behaved like "Off". Now `reduced` is its own animated tier, and ≤ 4 cores also gives reduced rather than static. Only Off, OS reduce, Save-Data, battery saver and ≤ 2 GB memory give `still`, which is one frame at t = 37 s, so the world stays visible.

## Diagram
```mermaid
flowchart LR
  G[SceneGate: OS reduce, Motion, Save-Data, cores, memory, battery] --> M{sceneMode}
  M -->|full| F[animated d=1 s=1 30fps]
  M -->|reduced / ≤4 cores| R[animated d=0.4 s=0.5 24fps]
  M -->|off / reduce / save-data / ≤2GB / battery| S[still: renderFrame 37s]
  F & R & S --> L[SceneLayer]
  L -->|supportsWebGL| GL[gl.ts: triangle + world fragmentSource]
  L -->|no WebGL / context lost| FB[fallback2d.ts Canvas 2D]
  GL -.webglcontextlost.-> FB
```

## Where it lives in this repo
- [apps/web/src/scenes/gating.ts](../apps/web/src/scenes/gating.ts): `sceneMode`, with the `full` / `reduced` / `still` settings
- [apps/web/src/scenes/gl.ts](../apps/web/src/scenes/gl.ts): `build` (compile, link, triangle, uniforms), `createGlRenderer` (fps-capped rAF, `fit`, `dispose`), `supportsWebGL`
- [apps/web/src/scenes/worlds/common.ts](../apps/web/src/scenes/worlds/common.ts): shared uniforms, hashes, `noise`, `fbm`, `finish`
- [apps/web/src/scenes/fallback2d.ts](../apps/web/src/scenes/fallback2d.ts): one `Spec` per world
- [apps/web/src/scenes/registry.ts](../apps/web/src/scenes/registry.ts): `resolveScene` (seasonal by IST month), lazy `loaders`
- [apps/web/src/scenes/SceneLayer.tsx](../apps/web/src/scenes/SceneLayer.tsx): picks the renderer, still vs start, and the hidden-tab pause
- Tests: [gating.test.ts](../apps/web/src/scenes/gating.test.ts) (table of gates → settings), [registry.test.ts](../apps/web/src/scenes/registry.test.ts), [SceneLayer.test.tsx](../apps/web/src/scenes/SceneLayer.test.tsx)

## Gotcha
- jsdom has no WebGL, so tests never run the shaders. A GLSL typo only shows up in a real browser, where `compile` throws, then `fail()` fires `webglcontextlost`, and the 2D fallback hides the problem. If a scene looks "flat", check the console for the shader info log.
- The fps cap is a skip inside rAF (`elapsed < interval - 1 → return`), and the clock advances by `elapsed × speed`, capped at 100 ms. Without that cap, coming back to a hidden tab would make the scene jump forward.

## Self-quiz
1. Why does "Reduced" still animate, while OS `prefers-reduced-motion` gives a still frame?
2. Why one oversized triangle instead of two triangles making a quad?

<details><summary>Answers</summary>

1. The in-app Reduced setting is the user asking for less motion, and density 0.4, speed 0.5 and 24 fps gives exactly that. The OS setting can mean motion sickness, so nothing moves, but the still frame keeps the world on screen.
2. It needs 3 vertices instead of 6, and there's no shared diagonal edge, which can cause a seam or duplicate shading of the pixels along it. The parts outside the screen are clipped for free.
</details>
