# E005 · Unlayered CSS beats Tailwind utilities

⭐ Key: **Any unlayered CSS beats every `@layer` rule, whatever the specificity. Put custom CSS in `@layer base` / `@layer components` so utilities can still override it.**

## Symptom
- `<div class="glass border-0">` (and other `border-*` utilities) still showed the `.glass` border.
- DevTools showed the utility rule as struck through, even though `.border-0` and `.glass` have the same specificity and the utility comes later.
- No error text. It failed silently.

## Root cause
- Tailwind v4 emits `@layer theme, base, components, utilities`.
- Cascade order: **unlayered > later layers > earlier layers**, and it's checked *before* specificity.
- `.glass {}` and `:focus-visible {}` were written at top level (unlayered), so they beat `@layer utilities`.

```mermaid
flowchart LR
  T[theme] --> B[base] --> C[components] --> U[utilities] --> N["unlayered (wins all)"]
  G[".glass border (unlayered)"] -.-> N
  X[".border-0 (utilities)"] -.-> U
```

## Fix
Before (`apps/web/src/styles.css`):
```css
@import "tailwindcss";
.glass { border: 1px solid var(--hairline); }
:focus-visible { outline: 2px solid var(--tint-ring); }
```
After ([`apps/web/src/styles.css`](../../apps/web/src/styles.css)):
```css
@layer base {
  :focus-visible { outline: 2px solid var(--tint-ring); }
}
@layer components {
  .glass { border: 1px solid var(--hairline); } /* now .liquid */
}
```
- Media queries wrap the layer (`@media (...) { @layer components { ... } }`) so they still go into the same layer.

## How to spot it next time
- A utility class is "ignored" and DevTools shows it crossed out by a less specific rule → look for top-level CSS.
- Rule: in a Tailwind file, nothing sits outside `@theme` / `@layer` except `@import`.

## Guarding test
- None automated. Review check: every rule in [`styles.css`](../../apps/web/src/styles.css) is inside an `@layer`.

## Self-quiz
1. `.a` is unlayered and `#id.b` is in `@layer utilities`. Which wins?
2. Why does `:focus-visible` belong in `base`, not `components`?

<details><summary>Answers</summary>

1. `.a`. Layer order is checked before specificity, and unlayered beats every layer.
2. It's an element-level default for the whole page, not a named component. In `base`, components and utilities can both override it.
</details>
