# 052 Slugs as keys

⭐ Key: **The user types a label ("Deep work"). The server turns it into a stable key ("deep-work"). Two labels that give the same slug collide, so the second gets 409.**

## What it is
- **Slug**: lowercase, every run of non `[a-z0-9]` characters becomes `-`, and `-` is trimmed from the ends.
- **Label** is for people and can be edited. **key** is for code: stable, URL-safe and unique per track.
- "Deep work", "deep  WORK" and "Deep-Work!" all become `deep-work`, so they count as the same metric.

## Why we use it here
- Metric values and charts refer to `key`, so a typo fix in the label doesn't orphan old data.
- The client never sends a key, so it can't pick a clashing or odd one. The server works it out, so there's one source of truth.

## Diagram
```mermaid
flowchart LR
  L["label: '  Pages Read '"] --> Z[Zod trim, 1–40] --> S["slugOf → pages-read"]
  S --> E{empty?}
  E -->|yes| C409[409]
  E -->|no| I["insert (track_id, key) unique"]
  I -->|conflict| C409
  I -->|ok| C201[201 + MetricDefinition]
```

## Where it lives in this repo
- [apps/api/src/modules/tracks/repo.ts](../apps/api/src/modules/tracks/repo.ts) has `slugOf` and `createMetric`
- [apps/api/src/tracks-routes.test.ts](../apps/api/src/tracks-routes.test.ts) has the cases "returns 201 and a slug key" and "clashing … returns 409"
- Uniqueness comes from the index: [051](051-safe-backfill-migration.md)

## Gotcha
- A label made only of symbols (e.g. "!!!") gives an empty slug. We reject it as 409 rather than store `""`.
- Uniqueness is per track. The same label on another track is fine (201 both times).

## Self-quiz
1. A track has the template metric `time`. What happens on `POST { label: "TIME" }`?
2. Why store `label` separately instead of showing the key?

<details><summary>Answers</summary>

1. 409. `slugOf("TIME")` is `time`, which already exists for that track.
2. Keys are lossy and must stay stable. The label keeps the user's own wording and casing and can change without breaking data.
</details>
