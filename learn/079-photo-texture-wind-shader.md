# 079 · A photo as a WebGL texture, bent by wind

⭐ Key: **The sakura scene is a real photo drawn inside the fragment shader. Each pixel reads the photo at a slightly shifted spot, so the canopy sways while the trunks and grass stay still. The animated petals are drawn over it in the same pass.**

```mermaid
flowchart LR
  IMG[sakura-photo.webp] -->|Image onload| TEX[texImage2D, FLIP_Y, CLAMP, LINEAR]
  TEX --> FS[fragment shader]
  FS -->|coverUv: crop like object-fit cover| UV
  UV -->|+ bend = noise and sine x wind x canopy mask| SAMPLE[texture2D]
  SAMPLE --> PETALS[petal layers on top] --> OUT[gl_FragColor]
```

- **Cover fit in GLSL:** compare the screen and photo aspect ratios to get the visible `span`, clamp the focus point so the crop stays inside the photo, then `centre + (uv - .5) * span`.
- **Wind without a mesh:** offset the sample position by `noise(...)` and `sin(t)`. The mask `smoothstep(.45, .85, q.y)` limits it to the treetops. 0.006 of the texture is about 6 px of sway.
- **WebGL 1 and odd-sized images:** an image that isn't a power of two needs `CLAMP_TO_EDGE` and no mipmaps, or it samples black.
- **No black flash:** upload a 1×1 pink pixel first, swap in the photo on `onload`, then redraw (still mode needs that redraw).
- **Weight:** 1066×1600 WebP at q72 is about 370 KB. It loads lazily with the sakura chunk, and the canvas renders at 0.75 scale, so more pixels wouldn't show.
- **Licence:** Unsplash License (free, credit appreciated). Photo by Redd Francisco, https://unsplash.com/photos/cherry-blossom-trees-52g-HBU9klU
