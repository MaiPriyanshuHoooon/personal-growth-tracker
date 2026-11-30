# 057 Rule-based insights

⭐ Key: **Rules on the server return data only: `{ type, severity, data }`. The web owns one fixed English template per `type`. AI can rephrase later from the same data, but it never decides what's true.**

## What it is
- `autoInsights(input)` is a list of plain `if` rules with thresholds: `behind_goal` (daysAhead < 0), `streak_at_risk`, `low_recall_topic` (< 0.6 with ≥ 5 reviews), `best_window`, `bpm_flat`, `cards_overdue` (> 10).
- Each result is a typed record, e.g. `{ type: "cards_overdue", severity: "warn", data: { overdue: 12 } }`. There's no prose in it.
- `insightText` in the UI switches on `type` and fills a template: "12 revision cards are overdue."

## Why we use it here
- Deterministic and free: no Gemini call, no quota, easy to cover with table tests.
- Splitting it this way means copy changes (wording, plurals, locale) never touch the API, and the API contract stays small and Zod-validated.
- Later, an agent can turn the same `data` into friendlier wording. The facts still come from the rules, so the AI can't invent a number. Agents propose, rules decide.

## Diagram
```mermaid
flowchart LR
  F[forecast] & S[streak] & R[revisionHealth] & T[timePatterns] & G["guitar bpmFlat (via index.ts)"] --> AI["autoInsights rules"]
  AI --> J["[{type, severity, data}]"]
  J -->|Zod contract| W["web insightText(type)"]
  W --> UI["'You are 5 days behind the 25 Jul 2027 goal.'"]
  J -.later.-> LLM["agent phrases it (optional)"]
```

## Where it lives in this repo
- [apps/api/src/modules/insights/domain/auto-insights.ts](../apps/api/src/modules/insights/domain/auto-insights.ts)
- [apps/api/src/modules/insights/domain/auto-insights.test.ts](../apps/api/src/modules/insights/domain/auto-insights.test.ts)
- Templates: `insightText` in [apps/web/src/insights/InsightsPage.tsx](../apps/web/src/insights/InsightsPage.tsx)

## Gotcha
- A new `type` needs three changes: the rule, `AUTO_INSIGHT_TYPES` in [contracts](../packages/contracts/src/index.ts) and a `case` in `insightText`. If the `case` is missing, the `switch` returns `undefined` and an empty row shows.
- Keep thresholds as named constants (`LOW_RECALL`, `OVERDUE_LIMIT`), and test right at the edge (0.6 vs 0.59, 10 vs 11).

## Self-quiz
1. Why not have the API return the finished sentence?
2. A topic has recall 0.4 from 3 reviews. Does it raise `low_recall_topic`?

<details><summary>Answers</summary>

1. Wording is a view concern. Keeping it on the web keeps the API stable, makes copy changes cheap, and lets AI phrasing slot in later on top of the same data.
2. No. It needs at least 5 reviews, so a few early misses don't trigger it.
</details>
