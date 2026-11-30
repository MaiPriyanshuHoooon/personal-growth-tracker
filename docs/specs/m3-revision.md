# M3 Revision: cards, gaps, 1/3/7/21/45 scheduler, Revise tab

## Scheduler (pure, `apps/api/src/modules/revision/domain/scheduler.ts`)
- `STEPS = [1, 3, 7, 21, 45]`. A card's `step` is the index of the interval that produced its current `dueOn`.
- `scheduleNew(createdOn)` → `{ step: 0, dueOn: createdOn + 1, pool: "active" }`.
- `fixedIntervalScheduler.next(card, grade, reviewedOn)` (implements `Scheduler`, FSRS later):
  - `miss` → `{ step: 0, dueOn: reviewedOn + 1, pool: "active" }` (from any pool).
  - `pass` at step `i < 4` → step `i + 1`, raw due `reviewedOn + STEPS[i + 1]`.
    - If `STEPS[i + 1]` is 3 or 7 the due date snaps to the Sunday on or after the raw date (Sunday review).
  - `pass` at step 4 (45 days done) or in the monthly pool → `{ step: 4, pool: "monthly", dueOn: firstSundayOfNextMonth(reviewedOn) }`.
- `resolveFromBlank(step, pool)` → true when the interval is 21 or 45 (step 3 or 4) in the active pool. Shown as a "Re-solve from blank" badge.
- `firstSundayOfNextMonth(date)` and `sundayOnOrAfter(date)` are exported and tested.
- `pickCumulative(cards, seed, limit = 5)`: deterministic (seeded) pick of at most `limit` monthly-pool cards with distinct topics. Same seed → same pick.

## Data (migration 0004)
- `cards(id, user_id, topic, front, back, step, due_on, pool, source, created_at, updated_at)`; `pool` ∈ active|monthly, `source` ∈ manual|gap|mock. Index `(user_id, due_on)`.
- `review_logs(id, user_id, card_id → cards cascade, grade, reviewed_on, reviewed_at)`; `grade` ∈ pass|miss.
- `gap_items(id, user_id, topic, note, status, card_id → cards set null, created_at)`; `status` ∈ open|carded.

## Contracts (`packages/contracts/src/index.ts`)
- `Card { id, topic, front, back, step, dueOn, pool, source, resolveFromBlank, createdAt }`
- `CardCreate { topic 1–80, front 1–500, back 1–2000, source? = manual }`, `CardUpdate` partial of topic/front/back.
- `CardReview { grade: "pass" | "miss" }`
- `DueResponse { date, due: Card[], cumulative: Card[], upcoming: { date, count }[] }` (upcoming = next 7 days, active pool only).
- `GapItem { id, topic, note, status, cardId|null, createdAt }`, `GapCreate { topic 1–80, note 0–500 }`, `GapToCard { front, back }`.

## API (all behind requireUser, every query scoped by userId, cross-user → 404)
- `GET /revision/due?date=` (default IST today) → `DueResponse`. `due` = active cards with `dueOn ≤ date`, oldest first. `cumulative` = `pickCumulative(monthly cards with dueOn ≤ date, seed = userId + date)`.
- `GET /cards` → `Card[]` by dueOn. `POST /cards` → 201 (scheduleNew from IST today). `PATCH /cards/:id`. `DELETE /cards/:id` → 204.
- `POST /cards/:id/review { grade }` → updated `Card`, writes a review log with `reviewed_on` = IST today.
- `GET /gaps` (open first). `POST /gaps` → 201. `POST /gaps/:id/card { front, back }` → 201 Card (topic from gap, source gap), gap becomes carded. `DELETE /gaps/:id` → 204.
- Bad input → 400 problem+json.

## Web: Revise tab (`apps/web/src/revision/RevisePage.tsx`)
- Session card: front shown, "Show answer" reveals back, then "Got it" (pass) / "Missed" (miss). Next card follows; empty state "All caught up".
- "Re-solve from blank" badge when `resolveFromBlank`. Monthly cumulative section when non-empty.
- Next 7 days strip from `upcoming`. Add-card form (topic, front, back). Gap list with add gap and "Make card".
- Reviews are optimistic; on error the card returns and an alert shows.
