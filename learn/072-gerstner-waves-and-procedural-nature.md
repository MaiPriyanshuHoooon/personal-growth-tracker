# 072 Gerstner waves and procedural nature (noise, fbm, cells)

⭐ Key: **The scenes use no images. The sea is a sum of Gerstner waves, which have sharp crests and flat troughs, raymarched as a height field. Snow, leaves, rain and stars are a grid of cells, each with a hashed random point. Clouds, mist, aurora folds and foam come from fbm, which stacks octaves of smooth noise.**

## What it is
- **Gerstner wave:** each water point moves in a circle, not only up and down. So the point is shifted sideways towards the crest (`disp += dir·Q·A·k·cos θ`) and then has height `A·sin θ`. `waveHeight` does this in 2 passes: pass 0 finds the sideways shift, and pass 1 reads the height at `xz − disp`. Up to 8 waves: wavelength `19·0.66ⁱ + 0.5`, `k = 2π/λ`, speed from deep-water dispersion `ω = √(g·k)` (×0.6 to calm it), amplitude ≈ 1.9 % of λ, directions spread around one heading.
- **fbm (fractal Brownian motion):** `noise` is a smooth value noise (hashed lattice corners blended with `f²(3−2f)`). `fbm` adds 5 octaves (`fbm3` adds 3), each one rotated by `mat2(1.6,1.2,-1.2,1.6)`, at double the frequency and half the amplitude. **Domain warping** (`fbm(q + 1.7·w)`, where `w` is itself fbm) gives the curly monsoon clouds and the cosmos nebula.
- **Cell particles:** `floor(p·scale + motion)` gives a cell id, and `hash24(cell)` gives a position, size, phase and a `present = step(r.z, uDensity·k)` flag. A pixel only checks its own cell, so 1,000 flakes cost the same as 10. Depth comes from stacking layers with different scale, speed and blur.

## Why we use it here
- Each world is a few KB of GLSL instead of megabytes of video, and it never loops visibly.
- `uDensity` only changes the `present` threshold (and the ocean march steps `24 + 14·d`), so Reduced thins the world without a second shader.

## What each world uses
| World | Technique |
|---|---|
| Ocean | 8 Gerstner waves; raymarch (5 waves, 24–38 steps) + 4 bisection steps; normal from finite differences at full 8 waves; Schlick Fresnel `0.02 + 0.98(1−cos)⁵` mixes deep teal with reflected sky; `pow(·,700)` sun glint; foam = steepness + `fbm3`; fog `1 − e^(−0.012·d)` |
| Winter | 3 `pineRidge` silhouettes (fbm3 hills + hashed triangle cones); 4 `snowLayer`s with gusty wind `sin` + `pow(sin·sin, 3)`; near flakes get a bokeh disc; fbm ground mist |
| Autumn / Spring | Leaf and petal SDFs (maple, oak, birch, five-notch petal); `tumble` uses `cos θ` to squash width (face → edge → face) and slides sideways; god rays = noise over the angle from the sun |
| Monsoon | Domain-warped fbm clouds, lit by the difference of two offset samples; rain = 1D column cells stretched into streaks in 3 layers, rotated by the wind; lightning in 20 s slots (off when `uSpeed = 0`); beads and trails on the glass |
| Aurora | 3 `curtain`s: fbm3 fold for the base line, **ridged** noise `1 − |2·fbm − 1|` for bright sheets, high-frequency noise for vertical rays, green → violet → pink with height; lake = sky sampled with fbm ripple |

## Diagram
```mermaid
flowchart LR
  H[hash21 / hash24] --> N[value noise]
  N --> FB[fbm: 5 octaves, rotate, x2 freq, /2 amp]
  FB --> W[domain warp fbm q+w] --> C[monsoon clouds, nebula]
  FB --> R[ridged 1-abs 2fbm-1] --> AU[aurora sheets]
  FB --> M[mist, foam, ridges]
  H --> CELL[cell particles] --> P[snow, leaves, rain, stars]
  G[Gerstner sum] --> RM[raymarch + bisect] --> O[ocean shading]
```

## Where it lives in this repo
- [apps/web/src/scenes/worlds/common.ts](../apps/web/src/scenes/worlds/common.ts): `hash*`, `noise`, `fbm`, `fbm3`, `rot`, `tumble`, `finish` (soft tonemap + dither)
- [ocean.ts](../apps/web/src/scenes/worlds/ocean.ts) · [winter.ts](../apps/web/src/scenes/worlds/winter.ts) · [autumn.ts](../apps/web/src/scenes/worlds/autumn.ts) · [spring.ts](../apps/web/src/scenes/worlds/spring.ts) · [monsoon.ts](../apps/web/src/scenes/worlds/monsoon.ts) · [aurora.ts](../apps/web/src/scenes/worlds/aurora.ts) · [cosmos.ts](../apps/web/src/scenes/worlds/cosmos.ts)

## Gotcha
- GLSL ES 1.0 loops need constant bounds, so the code writes `for(int i=0;i<8;i++){ if(float(i)>=count) break; }` rather than `i < count`.
- Too-steep Gerstner waves (large `Q·A·k`) fold over themselves and create loops in the surface. The steepness factor `.55/(k·WAVES)` keeps the sum below 1.

## Self-quiz
1. Why does the ocean march with 5 waves but take its normal from all 8?
2. How does `uDensity = 0.4` thin the snow without changing the shader?

<details><summary>Answers</summary>

1. The march runs up to 38 times per pixel, so it uses the big waves that set the shape. The normal is computed once, and the small waves only change lighting and glints, which is where you'd see them.
2. Each cell is drawn only if `hash.z < uDensity·0.6`. A lower density means fewer cells pass. The ones that pass are the same flakes as before, so the scene doesn't reshuffle.
</details>
