# E030 · Streak freeze fixtures were wrong twice

⭐ Key: **The code was right and two test rows were wrong: a 7th active day earns a freeze even after a miss, because the active-day count never resets. Before trusting hand-computed fixtures, write a quick throwaway reference implementation and compare.**

## Symptom
A throwaway reference implementation of the streak rules disagreed with two rows of [`streak.test.ts`](../../apps/api/src/modules/insights/domain/streak.test.ts):
```text
row "a missed Thu 11-26 breaks the run …"            fixture freezes: 0   reference: 1
row "6 active days earn nothing, so missed Sat 11-28 …" fixture freezes: 0   reference: 1
```

## Root cause
- Rule: +1 freeze each time the *total* active-day count hits a multiple of 7 (max 2). A miss resets the run, not the count.
- The fixture author counted freezes only up to the miss and forgot the active days after it. 6 active, a miss, then more active days: the 7th active day comes after the miss and earns a freeze.

## Fix
Before (reconstructed: the wrong rows were fixed before the first commit, so they are not in git history):
```ts
["a missed Thu 11-26 breaks the run", [...active("2026-11-20", 6), ...active("2026-11-27", 3)], [], { current: 3, longest: 6, freezes: 0, atRisk: true }],
["6 active days earn nothing, so missed Sat 11-28 breaks", [...active("2026-11-22", 6), on("2026-11-29")], [], { current: 1, longest: 6, freezes: 0, atRisk: true }],
```
After:
```ts
["a missed Thu 11-26 breaks the run; the 7th active day still earns a freeze", [...active("2026-11-20", 6), ...active("2026-11-27", 3)], [], { current: 3, longest: 6, freezes: 1, atRisk: true }],
["6 active days earn nothing, so missed Sat 11-28 breaks; the 7th on Sun 11-29 earns one", [...active("2026-11-22", 6), on("2026-11-29")], [], { current: 1, longest: 6, freezes: 1, atRisk: true }],
```
- No change to `streak.ts`. The row labels now say why the freeze is there.

## How to spot it next time
- For stateful rules (counters, carries, caps), hand-computed fixtures are fragile. Write a 15-line throwaway reference implementation, run every row through it, and look into any mismatch before writing the real code.
- Same family as [E025](E025-test-fixture-wrong-weekday.md): when GREEN code fails a freshly written row, suspect the fixture first, but prove it independently. Never bend the code to fit.
- Spell out the rule's subtle part in the row label ("the 7th active day still earns …").

## Guarding test
- [`apps/api/src/modules/insights/domain/streak.test.ts`](../../apps/api/src/modules/insights/domain/streak.test.ts), the two rows above in the `streak` table.

## Self-quiz
1. 3 active days, a miss, 4 active days, today not active. What are `freezes` and `current`?
2. Why use a reference implementation rather than just re-checking by hand?

<details><summary>Answers</summary>

1. The 7th active day earns 1 freeze and nothing uses it, so `freezes` = 1 and `current` = 4.
2. A second hand count usually repeats the first mistake. Code follows the rule literally, including the parts a person skips without noticing.
</details>
