# E046 · Text unreadable on Cherry blossom and other bright scenes

⭐ Key: **Cards were ~5% white with no blur, so over a bright photo the white text sat on light pink. Every content surface now sits on `--veil` (72% canvas + blur) and loose text gets a canvas halo.**

## Symptom
- Sakura: card text, form labels, page dates and help lines fade into the petals. Bubble pop showed the page through the game.

## Root cause
- `--card-bg` is `#ffffff0d` → `#ffffff06`; `.card` had no backdrop-filter.
- Secondary text (`--label-2/3`) on the scene had no backing at all.
- Bubble pop used `--mat-pop` at 10%.

## Fix
- `--veil: color-mix(canvas 72%)` as `background-color` on `.card`, week pills, career columns and fields, with a blur. Selected pill keeps `--tint`.
- `.main { text-shadow: var(--text-halo) }`; secondary labels outside cards lift towards `--label-1`.
- Heavier sakura scrim, chat bubbles 74% canvas, Bubble pop 92% `--mat-pop`.
- Worst case white pixel under 72% canvas still gives white text ≈ 8:1.

## How to spot it next time
- Switch to the brightest scene (Cherry blossom, Case File) and read small grey text first.
- Guarded by `deploy.test.ts` › "readable over every scene".
