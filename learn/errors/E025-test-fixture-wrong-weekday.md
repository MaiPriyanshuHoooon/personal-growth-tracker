# E025 · Scheduler test fixture had the wrong weekday

⭐ Key: **The code was right and the test row was wrong: Tue + 7 days is another Tuesday, so "Sunday on or after" is the *following* Sunday (12-20), not 12-13. Check fixture weekdays with `date -d` before trusting an expected date.**

## Symptom
`npm test` on the RED → GREEN run of [`scheduler.test.ts`](../../apps/api/src/modules/revision/domain/scheduler.test.ts), row "step 1 on Tue, +7 = Tue snaps to Sunday":
```text
AssertionError: expected '2026-12-20' to deeply equal '2026-12-13'
```
Raised by `toEqual` on the `dueOn` field.

## Root cause
- Reviewed Tue 2026-12-08, interval 7 → raw due Tue 2026-12-15. Sunday on or after 12-15 = Sun 12-20.
- The fixture author snapped from the *review* date (Sunday after 12-08 = 12-13) instead of from the *raw due* date.

## Fix
Before:
```ts
["step 1 on Tue, +7 = Tue snaps to Sunday", card(1), "2026-12-08", { step: 2, dueOn: "2026-12-13", pool: "active" }],
```
After:
```ts
["step 1 on Tue, +7 = Tue snaps to Sunday", card(1), "2026-12-08", { step: 2, dueOn: "2026-12-20", pool: "active" }],
```
- No change to `scheduler.ts`.

## How to spot it next time
- A date-maths test fails right after it's written and the code is a one-liner: suspect the fixture first.
- Verify by hand: `date -d 2026-12-08 +%a` → `Tue`; `date -d '2026-12-08 +7 days' +%F\ %a` → `2026-12-15 Tue`; `date -d 2026-12-20 +%a` → `Sun`.
- Put the weekday in the row label (as these rows do), so a wrong date reads wrong.

## Guarding test
- [`scheduler.test.ts`](../../apps/api/src/modules/revision/domain/scheduler.test.ts) `fixedIntervalScheduler.next: pass` table, row "step 1 on Tue, +7 = Tue snaps to Sunday", plus the [`sundayOnOrAfter`](../../apps/api/src/modules/revision/domain/scheduler.test.ts) table.

## Self-quiz
1. Card at step 1 reviewed Wed 2026-12-30. What's `dueOn`?
2. Why is a wrong fixture worse than a failing one?

<details><summary>Answers</summary>

1. +7 → Wed 2027-01-06 → Sunday on or after = 2027-01-10.
2. If the code had been bent to match it, the bug would ship with a green test. Watching it fail for the right reason ([E007](E007-regex-unescaped-test-helper.md)) catches both.
</details>
