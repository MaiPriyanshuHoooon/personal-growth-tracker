# E038 · Scenes static on phones, leaves/sunset missing on another laptop

⭐ Key: **Two separate causes. Phones: `sceneMode` turned every screen under 768 px into a still frame on purpose. Other laptop: no WebGL (graphics acceleration off or GPU blocklisted), so the plain 2D fallback ran, and it had no sun, small dot "leaves" and faint ribbons.**

## Symptom
- Phone: Autumn, Ocean and Aurora showed one frozen frame. Leaves never moved.
- Second laptop: Autumn without leaves, Ocean without the sunset, Aurora without the lights.

## Root cause
- `apps/web/src/scenes/gating.ts`: `gate.narrowScreen === true` returned `still`, so `(max-width: 767px)` alone stopped the animation.
- `supportsWebGL()` returns false when Chrome has hardware acceleration off (Chrome no longer falls back to software WebGL). `SceneLayer` then uses `fallback2d.ts`, which drew only a gradient, hills and tiny ellipses.
- "Reduced" mode set density 0.4; the autumn shader shows a leaf in a cell only when `hash < density * 0.2`, so very few leaves were left.

## Fix
- Narrow screens now get a `phone` setting: animated, density 0.7, speed 0.85, 24 fps. Only prefers-reduced-motion, Motion Off, Save-Data, 2 GB memory or battery saver still freeze the scene.
- Reduced density is 0.75 (was 0.4), so leaves stay visible.
- The 2D fallback now draws a sun and halo (Autumn, Ocean sunset, Cherry blossom), real leaf shapes in autumn colours, petals that flip, and brighter green/violet aurora ribbons.
- Canvas resolution is 0.9× CSS pixels on phones (0.6× on desktop), so leaves stop looking pixelated.

## How to spot it next time
- `document.querySelector('[data-testid=scene-layer]').dataset.sceneMode` tells you if the gate froze it.
- `chrome://gpu` → "WebGL: Hardware accelerated" or not. Without it you are looking at the fallback.

## Tests that guard it
- `apps/web/src/scenes/gating.test.ts`: "a narrow phone screen" gives the animated `phone` setting; with prefers-reduced-motion it is still.
- `apps/web/src/components/AppShell.test.tsx`: Motion Reduced keeps density 0.75.
