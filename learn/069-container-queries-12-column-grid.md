# 069 CSS container queries + a 12-column grid

⭐ Key: **`.main` is a size container (`container-type: inline-size`). When the content area itself is at least 900px wide, every `.stack` becomes a 12-column grid. Cards span 12 by default, or 4/6/8 with `.span-N`.**

## What it is
- A media query asks "how wide is the screen?". A container query (`@container (min-width: 900px)`) asks "how wide is my container?".
- `repeat(12, minmax(0, 1fr))`: 12 equal columns that can shrink to 0, so long text or charts can't push a column wider.
- `.stack > * { grid-column: span 12 }` makes full width the default. `.span-6` + `.span-6` = two halves, `.span-8` + `.span-4` = main + side.

## Why we use it here
- On desktop the nav sidebar takes about 280px. The screen may be 1100px while the content is only about 800px. A media query would pick the wide layout and squash cards. The container query sees the real width.
- `.page` caps content at `max-width: 1280px` with `margin-inline: auto`, so lines stay readable on big monitors.
- 12 divides by 2, 3, 4 and 6, so most layouts fit.

## Diagram
```mermaid
flowchart LR
  V[viewport 1100px] --> N[nav ~280px]
  V --> M[".main container ~820px"]
  M --> Q{"@container min-width 900px?"}
  Q -->|no| ONE[single column stack]
  Q -->|yes| G["12 columns: span-8 | span-4"]
```

## Where it lives in this repo
- [apps/web/src/styles.css](../apps/web/src/styles.css): `.main` (`container-type`), `.page` (1280 cap), `@container (min-width: 900px)` block
- [deploy.test.ts](../deploy.test.ts): "styles.css: layout system" (container, 1280 cap, `repeat(12,`, `.span-4/6/8`)

## Gotcha
- An element can't query itself. `.main` is the container and the `.stack`s inside it are styled. Putting `container-type` on `.stack` would do nothing for `.stack`.
- The `@container` block sits outside any `@layer`. Unlayered rules beat layered ones whatever the specificity, so it overrides `.stack` in `@layer components`. Moving it into a layer can quietly break the grid.

## Self-quiz
1. Why `minmax(0, 1fr)` and not just `1fr`?
2. Screen is 1000px, sidebar open. Media query or container query: which picks the right layout, and why?

<details><summary>Answers</summary>

1. `1fr` means `minmax(auto, 1fr)`, so a column can't shrink below its content's width. A wide table would stretch it. `minmax(0, 1fr)` keeps all 12 equal.
2. The container query. The content is about 720px, under 900, so it stays one column. A `min-width: 900px` media query would pick the grid and squash it.
</details>
