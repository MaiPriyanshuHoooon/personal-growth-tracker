# E006 · Invisible focus ring

⭐ Key: **A focus ring must contrast with whatever sits behind it (at least 3:1, WCAG 1.4.11). Give it its own token and test the ratio.**

## Symptom
- Tabbing through the nav and the tinted buttons showed no visible focus, so keyboard users lost their place.
- The ring measured ~1:1 against its background. No console error.

## Root cause
- The outline used `currentColor` / `--on-tint`. On a tinted button the ring took the text colour (`on-tint`), and the offset ring sat over the tint or canvas behind it. Same colour as the background, so invisible.
- `currentColor` changes with every component, so no single check could guarantee contrast.

## Fix
Before:
```css
:focus-visible { outline: 2px solid currentColor; }
.btn:focus-visible { outline-color: var(--on-tint); }
```
After: a dedicated token per accent and mode ([`packages/design-tokens/src/tokens.ts`](../../packages/design-tokens/src/tokens.ts)):
```ts
tintRing: rgba(tint, dark ? 0.8 : 0.9),
```
```css
:focus-visible { outline: 2px solid var(--tint-ring); outline-offset: 2px; }
.seg-opt:has(input:focus-visible),
.swatch:has(input:focus-visible) { outline: 2px solid var(--tint-ring); }
```
- `outline-offset: 2px` puts the ring over the canvas, so the canvas is the background to test against.

## How to spot it next time
- Tab through every screen in light and dark with each accent. If you can't see where you are, it's broken.
- Warning sign: `outline` set to `currentColor`, `inherit`, or a colour that's also used as a fill.
- Semi-transparent tokens need checking after compositing over the real background, not just as raw values.

## Guarding test
[`packages/design-tokens/src/tokens.test.ts`](../../packages/design-tokens/src/tokens.test.ts), `describe("contrast")`:
- `tintRing` on `canvas` ≥ 3 for every mode × accent (rgba composited over canvas first)
- `toCss` tests check that every accent block emits `--tint-ring`

## Self-quiz
1. Why composite `tintRing` over canvas before measuring?
2. Why is 3:1 the threshold and not 4.5:1?

<details><summary>Answers</summary>

1. It's rgba. What the eye sees is the mix with the canvas, and the raw colour's contrast would be wrong.
2. WCAG 1.4.11 (non-text contrast) requires 3:1 for UI component states like focus. 4.5:1 is for body text.
</details>
