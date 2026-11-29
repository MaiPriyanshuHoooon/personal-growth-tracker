# 010 TDD: red, green, refactor

⭐ Key: **Write a failing test first (red), the least code to pass it (green), then clean up with the tests as a safety net (refactor).**

## What it is
- **Red**: a test that describes the next behaviour and fails for the right reason.
- **Green**: the smallest change that passes. No extra features.
- **Refactor**: improve names and structure while all tests stay green.

## Why we use it here
- Rules like "a missed day never doubles up" are easy to break silently; tests pin them.
- Commits show failing → passing, so each feature is proven.
- Matches the agent flow: test-writer (red) → implementer (green) → reviewer (refactor).

## Diagram
```mermaid
flowchart LR
  R[RED<br/>failing test] --> G[GREEN<br/>minimal code] --> F[REFACTOR<br/>tests stay green] --> R
```

## Table-driven tests
One test body, many rows. Adding a case is adding a row.
```ts
it.each([
  { step: 0, passed: true,  nextStep: 1, dueInDays: 3 },
  { step: 1, passed: true,  nextStep: 2, dueInDays: 7 },
  { step: 3, passed: false, nextStep: 0, dueInDays: 1 },
])("step $step passed=$passed → step $nextStep", ({ step, passed, nextStep, dueInDays }) => {
  expect(schedule(step, passed)).toEqual({ step: nextStep, dueInDays })
})
```
```python
@pytest.mark.parametrize("hint_level, expected", [(0, 1), (2, 3), (3, 3)])
def test_hint_level_caps_at_three(hint_level, expected):
    assert next_hint_level(hint_level) == expected
```

## Project rule
- Before writing a new test, look for an existing `it.each` / `parametrize` table for that behaviour and **add a row**.
- New test function only when the behaviour is truly different (different setup or assertion).
- Why: fewer test bodies, edge cases visible side by side, gaps obvious.

## Where it lives in this repo
- `apps/api/src/modules/<m>/*.test.ts`, domain tests next to `domain/` (planned)
- `apps/agents/tests/` run with `uv run pytest` (planned)

## Gotcha
- A test that never failed proves nothing; watch it go red first.
- Green means minimal: resist adding the "next" feature before its test exists.

## Self-quiz
1. You find a bug where step 4 + pass gives the wrong date. What do you write first?
2. Why add a row instead of a new `it(...)`?

<details><summary>Answers</summary>

1. A new row in the existing scheduler `it.each` table that reproduces it, and watch it fail.
2. Same behaviour, same assertion: one table keeps cases comparable and the suite small.
</details>
