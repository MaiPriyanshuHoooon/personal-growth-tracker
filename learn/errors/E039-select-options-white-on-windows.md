# E039 · Dropdown options white until hovered (Windows)

⭐ Key: **`.field-control` gives the `<select>` a see-through background (`var(--fill-1)`) and white text. Windows draws the options popup with its own white background but keeps the inherited white text, so options are invisible until hover highlights them. Fix: give `select option` an opaque background and text colour from the tokens.**

## Symptom
- Career "Stage" dropdown (and every other select) on a Windows laptop: options looked blank/white; each became readable only under the mouse.

## Root cause
- Native option popups ignore translucent backgrounds; the `color` still inherits `var(--label-1)` (white in dark looks). macOS renders its own dark menu, so it looked fine on the Mac.

## Fix
- `apps/web/src/styles.css`: `select option, select optgroup { background-color: var(--canvas-raised); color: var(--label-1); }`.

## How to spot it next time
- Any dark theme with a translucent form control background: open a `<select>` on Windows Chrome/Edge.

## Test that guards it
- `deploy.test.ts` → "styles.css: readable select options".
