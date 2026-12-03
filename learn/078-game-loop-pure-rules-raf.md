# 078 · Game loop: pure rules + requestAnimationFrame

⭐ Key: **Bubble pop keeps every rule in plain functions (`step`, `pop`, `spawn` in `apps/web/src/game/bubbleRules.ts`). React only runs the clock and draws. The rules are tested without a browser, timers or canvas.**

```mermaid
flowchart LR
  RAF[requestAnimationFrame tick] -->|elapsed ms, now| STEP[step game]
  TAP[pointerdown on bubble] --> POP[pop game id now]
  STEP --> STATE[(Game state)]
  POP --> STATE
  STATE --> DRAW[React renders buttons with translate3d]
```

- **Same input, same output:** `step(game, elapsedMs, now, { moving, random })`. Random and time come in as arguments, so tests pass `() => 0.5` and a fixed `now`.
- **Clamp the delta:** `Math.min(64, now - last)`, so a backgrounded tab doesn't teleport every bubble.
- **Skip hidden tabs:** `document.hidden` means no step.
- **Reduced motion:** `moving: false` keeps bubbles still; they fade out after 4 s instead of floating away.
- **Motion rule:** bubbles move only with `transform` (compositor-only, no layout).
- Difficulty is just data: `levelOf(score)` sets speed, spawn interval and thorn chance.

JS → TS note: `as const` on `BUBBLE_KINDS` turns the array into a union type `"plain" | "tiny" | ...`, so `Record<BubbleKind, number>` forces a value for every kind.
