# 015 Design tokens and theming

⭐ Key: **Components use named tokens (`--color-text`), never raw colours; switching theme or accent only changes which values the tokens hold.**

## What it is
- **Design token**: a named design decision (colour, radius, space, shadow) kept in one source file.
- **CSS custom properties**: `--name: value` on `:root`, read with `var(--name)`; they cascade and can change at runtime.
- **Attribute theming**: `<html data-theme="dark" data-accent="spruce">` selects which token values apply.

## Why we use it here
- Light/dark plus 5 accents (ember, spruce, crimson, violet, azure) without touching any component.
- One source in `packages/design-tokens` feeds CSS vars and Tailwind v4 `@theme`.

## Diagram
```mermaid
flowchart LR
  SRC[tokens.ts] -->|build script| CSS[tokens.css<br/>CSS variables]
  CSS --> TW[Tailwind @theme]
  HTML["html data-theme, data-accent"] --> CSS
  TW --> CMP[Components<br/>tokens only]
  NF[inline no-flash script] -->|sets attributes before paint| HTML
```

## Shape
```css
:root { --color-bg: #fff; --color-text: #111; }
[data-theme="dark"] { --color-bg: #0b0b0c; --color-text: #f2f2f2; }
[data-accent="spruce"] { --color-accent: #1f7a5a; --color-on-accent: #fff; }
[data-accent="azure"]  { --color-accent: #7cc4ff; --color-on-accent: #0b1b2b; }
.button { background: var(--color-accent); color: var(--color-on-accent); }
```
```html
<script>
  const saved = localStorage.getItem("theme")
  const dark = saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches
  document.documentElement.dataset.theme = dark ? "dark" : "light"
</script>
```
- Inline in `<head>`, before CSS paints; allowed by its sha256 hash in the CSP.

## Contrast AA
- Normal text ≥ 4.5:1, large text (24px, or ~19px bold) and UI parts ≥ 3:1.
- A CI test checks every text/background token pair in every theme × accent.
- Light accents like azure get dark ink (`--color-on-accent`).

## Where it lives in this repo
- `packages/design-tokens/tokens.ts` → generated `tokens.css` (planned)
- No-flash script in `apps/web/index.html` (planned)

## Gotcha
- Without the inline script, the page paints light then flips dark: a visible flash.
- Changing the inline script changes its hash; update the CSP or it gets blocked.

## Self-quiz
1. Why must the theme script be inline instead of in the bundle?
2. What ratio does body text need for AA?

<details><summary>Answers</summary>

1. The bundle loads after first paint; only an inline head script runs early enough to avoid the flash.
2. 4.5:1.
</details>
