# 017 Glass materials and backdrop-filter

⭐ Key: **`backdrop-filter` blurs whatever is *behind* an element; a material is that blur plus a translucent fill, a hairline and an edge light, with a solid fallback when blur is off or unwanted.**

## What it is
- **`backdrop-filter: blur(40px) saturate(170%)`**: the browser grabs the pixels behind the element, blurs them, boosts colour, then draws the element's own (semi-transparent) background on top. `filter` blurs the element itself, `backdrop-filter` blurs what is under it.
- **Layered material** (Apple recipe, from ForenSight):
  - Label ramp `--label-1..4`: primary to quaternary text as rgba of one ink colour, so text sits on any glass.
  - Fills `--fill-1..3`: faint rgba tints for wells, rows and pressed states.
  - `--hairline` / `--hairline-strong`: ~8.5% alpha 1px borders that separate without boxing.
  - `--edge-light`: bright 1px top edge, as if light catches the rim.
- **Material tokens**: `--mat-chrome` (blur 40px), `--mat-toolbar`, `--mat-sheet` (blur 56px), `--mat-pop` (blur 24px). Heavier = structure, lighter = interactive; blur grows with surface size.

## Why we use it here
- The Quiet Glass look: content floats over ambient light pools and scenes, yet stays readable.
- One recipe drives 2 modes × 5 accents; only the token values change (see [015](015-design-tokens-theming.md)).

## Diagram
```mermaid
flowchart TB
  BG[Canvas + light pools / scene] -->|pixels behind| BF["backdrop-filter<br/>blur + saturate"]
  BF --> FILL[Translucent fill<br/>--mat-*]
  FILL --> EDGE[Hairline ring + edge-light top line]
  EDGE --> TXT[Text in label ramp<br/>--label-1..4]
  Q{"@supports backdrop-filter<br/>and no reduced-transparency?"} -->|no| SOLID[Solid surface fill]
  Q -->|yes| BF
```

## Why heavy blur costs GPU
- Every frame the glass (or what is behind it) changes, the GPU re-reads the backdrop region and runs the blur kernel over it.
- Cost grows with **blur radius × blurred area**. A 56px blur on a full-screen sheet is far more work than 16px on a button.
- Each glass layer is its own compositing layer: more memory, and glass stacked on glass blurs twice.
- So: blur only floating chrome and cards, never nest glass in glass, keep scrolling content behind small surfaces.

## Fallback shape
```css
.glass { background: var(--surface); }                 /* solid by default */
@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
  .glass { background: var(--glass); backdrop-filter: blur(20px) saturate(180%); }
}
@media (prefers-reduced-transparency: reduce) {
  .glass { background: var(--surface); backdrop-filter: none; }
}
```
- Solid first, glass as an upgrade: old browsers and users who asked for less transparency both get a readable surface.

## Where it lives in this repo
- [apps/web/src/styles.css](../apps/web/src/styles.css): `.glass` with the `@supports` upgrade and reduced-transparency fallback.
- [apps/web/src/components/GlassCard.tsx](../apps/web/src/components/GlassCard.tsx), nav in [AppShell.tsx](../apps/web/src/components/AppShell.tsx).
- Material, label, fill and edge-light tokens are specified in [packages/design-tokens/src/tokens.test.ts](../packages/design-tokens/src/tokens.test.ts) (tests first; values land in `tokens.ts`).
- Spec: [docs/design.md](../docs/design.md) → Principles.

## Gotcha
- Safari still needs `-webkit-backdrop-filter`; ship both lines.
- An ancestor with `overflow: hidden` + transform, or `opacity < 1`, can make the backdrop look empty: the filter only sees what is behind it in its own stacking context.

## Self-quiz
1. Why is the solid background written first and the blur inside `@supports`?
2. Which costs more: 56px blur on a full-screen sheet or 16px on a tab button? Why?

<details><summary>Answers</summary>

1. Browsers without support, and users with `prefers-reduced-transparency`, must still get a readable opaque surface; glass is a progressive upgrade.
2. The sheet: blur work scales with radius and the area being blurred, and the sheet is huge on both.
</details>
