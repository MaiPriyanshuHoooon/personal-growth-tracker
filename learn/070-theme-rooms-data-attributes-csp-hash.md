# 070 Theme rooms via data attributes + a CSP-hashed pre-paint script

⭐ Key: **The theme is a set of attributes on `<html>` (`data-mode`, `data-accent`, `data-room`). Generated CSS swaps the custom properties for each. A tiny inline script sets them before first paint, so there's no flash. The CSP allows only that script, by its exact sha256 hash.**

## What it is
- `toCss()` turns tokens into selectors: `:root[data-mode="dark"]`, `:root[data-accent="ember"]`, `:root[data-mode][data-accent][data-room="violet"]`. The room selector has more attributes, so it's more specific and wins over mode and accent.
- A "look" maps to `[mode, room]`: `graphite` = `["dark", null]`, `violet` = `["dark", "violet"]`, `system` = no `data-mode`, so `prefers-color-scheme` decides.
- The `<head>` script reads `localStorage["pgt-theme"]`, checks every value against a fixed list (unknown → default `violet`), and sets the attributes before the body renders.

## Why we use it here
- React only runs after the JS bundle loads. Setting the theme there would paint the default first and then flash. A blocking inline script in `<head>` runs before paint.
- CSP `script-src 'self'` has no `'unsafe-inline'`, so injected inline scripts (XSS) are blocked. `'sha256-…'` whitelists our one script and nothing else.
- Components only read `var(--…)`. A theme switch is an attribute change, with no re-render of styles.

## Diagram
```mermaid
sequenceDiagram
  participant B as Browser
  participant H as index.html head script
  participant C as tokens CSS
  participant R as React
  B->>B: CSP check: script hash matches header?
  B->>H: run inline script
  H->>H: read localStorage, validate look/accent
  H->>B: set data-mode / data-accent / data-room on html
  B->>C: match :root[data-…] → custom properties
  B->>B: first paint, already themed
  R->>B: later, user changes look → setAttribute again
```

## Where it lives in this repo
- [packages/design-tokens/src/css.ts](../packages/design-tokens/src/css.ts): `toCss`, `modeVars`, `accentVars`, `roomVars`
- [apps/web/index.html](../apps/web/index.html): the pre-paint script
- [vercel.json](../vercel.json): `Content-Security-Policy` with `'sha256-…'`
- [deploy.test.ts](../deploy.test.ts): hashes the inline script and expects it in `script-src`, runs the script with a fake `localStorage` across a table of looks, and checks there's no `unsafe-inline`/`unsafe-eval`

## Gotcha
- The hash covers every byte between `<script>` and `</script>`, whitespace included. Any edit to the script (even re-indenting) changes it. Update the hash in `vercel.json`, or prod blocks the script and the theme flashes. `deploy.test.ts` catches this.
- Never trust `localStorage`: `{ look: "<script>" }` must fall back to the default. That's why the script uses `hasOwnProperty` and `indexOf` against fixed lists, never the raw value.

## Self-quiz
1. Why not add `'unsafe-inline'` to `script-src` and skip the hash?
2. Why does `data-room` need `[data-mode][data-accent]` in its selector?

<details><summary>Answers</summary>

1. That would allow any inline script, including one an attacker injects, which removes the CSP's main XSS protection. A hash allows exactly one known script.
2. Specificity. The accent rules are `:root[data-mode][data-accent]` (2 attributes). The room rule has 3, so its colours win however the rules are ordered.
</details>
