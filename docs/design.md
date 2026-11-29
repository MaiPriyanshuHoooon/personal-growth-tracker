# Design system: Quiet Glass (ported from ForenSight)

Source of truth for the look: ForenSight's report UI.
- Tokens and base: `../ForenSight/src/report-template/src/next/styles/foundation.css`
- Themes: `theme-blue.css`, `theme-more.css`, `theme-paper.css` (same folder)
- Shell additions: `shell.css`

Copy the system and its values. Do not copy forensic-specific parts (severity tiers, IOC hatch, case panel, print exhibits).

## Principles
- Dark-first. A quiet canvas with static ambient light pools behind glass (`body::before`, no animation).
- Apple label ramp: `--label-1..4` (primary to quaternary) as rgba on the canvas. Fills `--fill-1..3`, `--hairline`, `--hairline-strong`, `--edge-light` (bright 1px top edge where light catches a material).
- Exactly one interactive colour per theme: `--tint`, `--tint-strong`, `--tint-fill`, `--tint-ring`, `--tint-fill-weak`, `--tint-edge`. Data marks use `--data` / `--data-soft`, never the tint.
- Materials: heavier means structure, lighter means interactive. Blur grows with surface size.
  - `--mat-chrome` (sidebar and tab bar, blur 40px saturate 170%)
  - `--mat-toolbar`
  - `--mat-sheet` (blur 56px)
  - `--mat-pop` (blur 24px)
  - Each has a solid fallback under `prefers-reduced-transparency` and without `backdrop-filter` support.
- Shadows: `--shadow-card`, `--shadow-sheet`, `--shadow-pop`. Card surface: `--card-bg` gradient. Hero: `--hero-base` + `--hero-glow`.
- Type: system font stack `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Inter", sans-serif`.
  - Ramp with size, leading and tracking moving together: caption 11 · footnote 12 · subhead 13 · body 15 · callout 16 · headline 17 · title3 20 · title2 26 · title1 34 · display 76. Bigger sizes get tighter tracking (values as in foundation.css).
  - Tabular numbers for all metrics.
- Spacing on a 4px base (`--s1..--s16`).
- Radii: pill 999 · chip 8 · control 10 · row 14 · pop 14 · card 22 · sheet 30 · sidebar 28. Concentric: a bigger surface gets a bigger radius.
- Motion: `--ease: cubic-bezier(.32,.72,0,1)`, `--t-fast 120ms`, `--t-base 280ms`, `--t-sheet 420ms`. Springs (motion/react) for press and layout.
- Shell:
  - Desktop: floating inset sidebar (`--sidebar-inset` 12px, radius 28, chrome material, edge-light top line and hairline ring).
  - Phone: the same material as a floating bottom tab bar with a 12px inset.
  - Large title (title1).

## Themes (`data-theme` on `<html>`)
Your five accent names become ForenSight-style dark "rooms". Light mode is one light theme.

| Name | Source | Notes |
|---|---|---|
| `azure` (default) | ForenSight `blue` | Deep navy canvas, systemBlue tint, cyan→blue light pools |
| `spruce` | ForenSight `spruce` | Forest canvas, mint-teal tint |
| `ember` | ForenSight `ember` | Smoked-brown canvas, ivory tint, copper light |
| `violet` | ForenSight `aubergine` | Violet-ink canvas, indigo tint |
| `crimson` | new, same recipe | Deep wine canvas (`~#12060a`), rose tint (`~#ff8a9a`, kept clear of status red), red-magenta light pools |
| `paper` (light) | ForenSight `paper` | Warm paper canvas, ink-blue tint, shadows not hairlines |

- Mode `system | light | dark`: light → `paper`. Dark → the chosen room (default `azure`). System follows `prefers-color-scheme`.
- Saved per user (server later, localStorage now). An inline pre-paint script allow-lists the stored values.

## Status colours (shared by every theme)
For app meaning (done, due, at risk, missed), not severity. Apple dark system colours, with darker versions on paper:
- good `#30d158`
- warn `#ffd60a`
- risk `#ff9f0a`
- bad `#ff453a`
- Paper: `#248a3d`, `#8a6d00`, `#c45a00`, `#d70015`

## Contrast (tested)
- `--label-1` and `--label-2` on the canvas ≥ 4.5:1.
- `--tint` on the canvas ≥ 3:1 (non-text) and ≥ 4.5:1 where it is used as text.
- The focus ring `--tint-ring` (composited on the canvas) ≥ 3:1.
- Text on the primary button (`--on-tint`) vs `--tint` ≥ 4.5:1.
