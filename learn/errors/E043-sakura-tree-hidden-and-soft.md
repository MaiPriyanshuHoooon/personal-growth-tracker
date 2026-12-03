# E043 · Cherry blossom tree looked blurred

⭐ Key: **The tree was drawn at the far left (`tx=-.5*asp+.12`), right under the frosted sidebar, so all you saw was a pink smear.**

- Other causes: desktop scenes rendered at 0.6× and were stretched up (soft edges), and the scrim put a 35% dark wash over the whole scene (55% at the top).
- Fix: the tree now sits on the right with a tapered trunk, five limbs (`limb` capsule SDF with a 1.6 px edge) and seven blossom clusters (`cluster` + two rotated, jittered `blossoms` layers). Desktop renders at 0.75×, and the sakura scrim is lighter (`.scene[data-scene="sakura"] .scene-scrim`).
- Spot it next time: hide `.scene-scrim` in devtools and compare; check that a scene's subject isn't under the sidebar (left 272 px on desktop).
- Guard: visual check only (shaders don't run in jsdom). `registry.test.ts` still loads the module.
