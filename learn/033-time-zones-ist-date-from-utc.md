# 033 Time zones: IST calendar date from a UTC instant

⭐ Key: **A `Date` is one instant with no zone; to get the IST calendar date add +5:30 to the epoch ms and read the UTC fields. IST midnight is 18:30Z the previous UTC day.**

## What it is
- **Instant vs calendar date**: `Date` stores ms since 1970-01-01T00:00Z. "Which day/month is it" only exists once you pick a zone.
- **IST = UTC+5:30, no DST**: a fixed offset works all year, so `new Date(t + 5.5h).getUTCMonth()` gives the IST month. No `Intl` or tz library needed.
- **The boundary**: IST 00:00 on Dec 1 = 30 Nov 24:00 - 5:30 = **2026-11-30T18:30:00Z**. From 18:30Z to 23:59Z, UTC still says "yesterday" while India is already on the next day.

## Why we use it here
- `seasonFor` picks the scene season by IST month (users are in India), and the server picks "today" for tasks the same way ([031](031-optimistic-ui-and-undo.md)).
- `getMonth()` (local zone) would depend on the browser's zone and break tests on a CI box in UTC; the `+offset` then `getUTC*` trick is zone-independent.

## Diagram
```mermaid
flowchart LR
  U["instant 2026-11-30T18:30:00Z"] --> A["+ 5.5 h<br/>(19 800 000 ms)"]
  A --> S["shifted: 2026-12-01T00:00Z"]
  S --> M["getUTCMonth() = 11 (Dec)"]
  M --> W["seasonByMonth[11] = winter"]
  U -.->|"plain getUTCMonth() = 10 (Nov)<br/>wrong for India 18:30-23:59Z"| X[off by one day]
```

## Where it lives in this repo
- [`apps/web/src/scenes/season.ts`](../apps/web/src/scenes/season.ts): `istOffsetMs = 5.5 * 60 * 60 * 1000`; `seasonFor(date) = seasonByMonth[new Date(date.getTime() + istOffsetMs).getUTCMonth()]`; `suggestedAccent` builds on it.
- [`apps/api/src/modules/tasks/repo.ts`](../apps/api/src/modules/tasks/repo.ts): same trick, `IST_OFFSET_MS = 330 * 60 * 1000`, sliced to `YYYY-MM-DD`.
- Tests: [`season.test.ts`](../apps/web/src/scenes/season.test.ts) month-edge cases at `…T18:30:00Z` (e.g. `2026-02-28T18:30:00Z` → spring, `2026-12-31T18:30:00Z` → winter); [`tasks.test.ts`](../apps/api/src/modules/tasks/tasks.test.ts) `18:29:59Z` vs `18:30:00Z`.

## Gotcha
- The shifted `Date` is a fake instant. Only read `getUTC*` / `toISOString()` from it; never store it or pass it on as "the time".
- A fixed offset only works for zones without DST. For a multi-country app use `Intl.DateTimeFormat(…, { timeZone })` or `Temporal`.

## Self-quiz
1. What UTC instant is IST midnight on 1 March 2026?
2. Why `getUTCMonth()` on the shifted date instead of `getMonth()` on the original?

<details><summary>Answers</summary>

1. `2026-02-28T18:30:00Z`.
2. `getMonth()` uses the machine's local zone, so results change between an Indian laptop and a UTC CI runner. Shifting by the fixed offset and reading UTC fields gives the IST answer everywhere.
</details>
