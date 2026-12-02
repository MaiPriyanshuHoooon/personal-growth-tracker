# Living scenes (realistic seasonal worlds)

Priyanshu, 2 Dec 2026: today's scenes are "basic white small dots on our present themes". He wants each scene to be its own world, the most detailed and realistic version, and "Reduced" currently just turns the scene off.

## Bug: Reduced = Off
`scenes/gating.ts` returns `static` for any motion setting that is not `full`. New rule:
- `full` → animated at full density and speed.
- `reduced` → animated at 40% density, 50% speed, 24 fps cap.
- `off`, OS `prefers-reduced-motion: reduce`, Save-Data, battery saver, ≤2 GB memory → one still frame of the same scene (the world stays visible, nothing moves).
- ≤4 cores → reduced (not static).

## Scenes (picker order)
`calm` (none), `seasonal` (auto by IST date: winter Dec–Feb, spring Mar–Apr, summer May, monsoon Jun–Sep, autumn Oct–Nov), `winter`, `autumn`, `spring`, `monsoon`, `ocean`, `aurora`, `cosmos`. Old saved `seasons` migrates to `seasonal`.

Each scene paints the whole backdrop (sky, light, landscape, weather) behind the app. It replaces the room's ambient glow, and the room still colours the UI (cards, tint, labels). A readability scrim sits between scene and content: `linear-gradient(180deg, canvas 0% → transparent 30% → canvas 85%)` at the room canvas colour plus a 35% canvas wash, so labels keep ≥ 4.5:1 on cards.

## Rendering
- One full-screen WebGL fragment shader per scene, on one canvas: GPU, no dependencies, no images. Rendered at `min(devicePixelRatio, 1) × 0.6` of the viewport and stretched by CSS (soft by design). Capped at 30 fps on full, 24 on reduced. Paused when the tab is hidden or the scene scrolls out. `uTime`, `uResolution`, `uDensity`, `uSpeed`, and the room `uTint` (vec3) are uniforms.
- No WebGL (or a context lost) → Canvas 2D fallback with the same palette and fewer layers. Never a blank page.
- Still frame (`off`, OS reduce) = render once at t = 37 s and stop.
- Lazy-loaded chunk per scene; nothing loads for `calm`.

## Look of each scene (what "realistic" means here)
- **Winter (night snowfall):** deep blue-violet sky gradient with a faint moon halo. Three silhouetted pine-ridge layers with atmospheric fog between them, getting lighter with distance. Snow in 4 depth layers: far flakes tiny, slow and dim; near flakes large, soft (bokeh disc with a bright core) and fast. Each flake sways on its own sine plus a shared slowly drifting wind with occasional gusts. A thin ground mist band. Occasional sparkle where light hits a flake.
- **Autumn (golden hour forest):** warm amber-to-rose low-sun sky with god rays slanting from top left. Blurred tree-line silhouettes and warm bokeh circles of backlit foliage. Maple, oak and birch leaf shapes (procedural SDF) in red, orange, ochre and brown, tumbling in 3D: the tumble angle drives the projected width (face → edge → face) and the sideways slip, so leaves glide and flutter instead of falling straight. Near leaves are larger and slightly defocused. Drifting dust motes in the light shafts.
- **Spring (sakura morning):** soft pastel dawn sky, distant hills in haze, cherry branches as a soft-edge silhouette at the top corners, five-notch petals tumbling and spinning (same tumble model as autumn, lighter and slower), pollen glints.
- **Monsoon (rain at dusk):** heavy slate clouds made of layered fbm noise, slow-drifting. Rain streaks in 3 depth layers, angled by wind, with motion blur (stretched streaks). Distant lightning flashes that light the clouds from inside every 12–30 s (none on still frames). A wet-glass layer: a few drops beading on the "window" that slide down and leave trails.
- **Ocean (sunset sea):** a sum of 6–8 Gerstner waves (direction, wavelength, steepness, speed) raymarched as a height field seen from a low camera. Sky gradient with the sun near the horizon and a glittering specular sun path on the water. Fresnel: the horizon reflects the sky, near water shows deep teal. Foam on steep crests. Light mist on the horizon.
- **Aurora (arctic night):** star field with twinkle, then 2–3 aurora curtains from ridged fbm noise sheared upward with vertical streaks, green core fading to violet and pink tops, slowly folding. A snowy horizon and a faint lake reflection of the curtains.
- **Cosmos (deep space):** multi-octave fbm nebula in the room's tint and a complementary hue, dust lanes, three star layers with parallax drift, a few bright stars with diffraction spikes, a rare shooting star (none on still frames).

## Tests (unit, jsdom: shaders are not run)
- Gating table: full / reduced / off × OS reduce / save-data / cores / memory → `{ mode: "animated" | "still", density, speed, fps }`.
- Scene registry: every scene name has a loader, `calm` has none, `seasonal` resolves by IST date (table of dates), the old `seasons` value migrates.
- SceneLayer: no WebGL → 2D fallback renderer is created; still mode renders exactly one frame; hidden tab stops the loop; changing scene disposes the old renderer (GL context released); the scrim element is present whenever a scene is.
- Picker: Theme sheet shows Scene options with names and small preview swatches; Motion shows Full / Reduced / Off, and Reduced keeps the scene animated (`data-scene-mode="animated"` with `data-density="0.4"`).
