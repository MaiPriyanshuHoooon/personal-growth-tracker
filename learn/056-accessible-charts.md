# 056 Accessible charts

⭐ Key: **Each chart's title is the question it answers. The SVG is `aria-hidden`, and a `<details>` "Show data" table carries the same numbers for screen readers and keyboard users. Recharts loads as its own lazy chunk, so the first paint doesn't pay for it.**

## What it is
- **Question as title**: "Am I doing what I planned each week?" instead of "Plan vs actual". The reader knows what to look for before reading the chart.
- **Table fallback**: Recharts SVG is noise to a screen reader. A real `<table>` with `<th scope="col">` inside a native `<details>` is focusable, toggles without JS and stays out of the way for sighted users.
- **Lazy chunk**: `lazy(() => import("./Charts"))`. Only `Charts.tsx` imports `recharts`, so Vite splits the library out with it, and `<Suspense>` shows "Loading charts".

## Why we use it here
- WCAG 1.1.1 (non-text content): charts need a text equivalent, and the table is that equivalent.
- Recharts plus its d3 parts are large. The Insights summary cards render first, and the charts arrive later. Same idea as alphaTab in [048](048-lazy-loading-heavy-library.md).
- `isAnimationActive={false}` means no chart motion to gate for reduced motion. Colours are tokens (`var(--tint)`, `var(--hairline)`).

## Diagram
```mermaid
flowchart TD
  P[InsightsPage] -->|summary + charts fetched| S[Suspense]
  S -->|"import('./Charts')"| C[Charts chunk + recharts]
  C --> CS[ChartSection]
  CS --> H3["h3: question"]
  CS --> SVG["div aria-hidden: chart"]
  CS --> DT["details › Show data › table"]
  CS -->|no rows| E["'No data yet'"]
```

## Where it lives in this repo
- [apps/web/src/insights/Charts.tsx](../apps/web/src/insights/Charts.tsx): `ChartSection`
- [apps/web/src/insights/InsightsPage.tsx](../apps/web/src/insights/InsightsPage.tsx): `lazy` + `Suspense`
- [apps/web/src/insights/Charts.test.tsx](../apps/web/src/insights/Charts.test.tsx)

## Gotcha
- Any static `import … from "recharts"` (or from `./Charts`) in an eagerly loaded file pulls the library back into the main bundle. Keep it behind the dynamic import.
- jsdom has no layout. `ResponsiveContainer` needs a stubbed `ResizeObserver` and still measures 0×0. Test the headings and the tables, not the SVG.

## Self-quiz
1. Why `aria-hidden` on the chart rather than an `aria-label` describing it?
2. How would you check that Recharts really is a separate chunk?

<details><summary>Answers</summary>

1. A label can't carry dozens of data points. The table already gives the exact numbers, so hiding the SVG avoids reading out duplicate, meaningless shapes.
2. Run `npm run build` and look in `dist/assets`: there should be a separate `Charts-*.js` holding recharts, and the main entry shouldn't contain it.
</details>
