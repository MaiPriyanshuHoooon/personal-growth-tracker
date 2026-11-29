# E007 · Unescaped regex in a test helper

⭐ Key: **Test helpers are code and can have bugs. Write the test, watch it fail, and check the failure message blames the code, not the helper.**

## Symptom
A tokens test kept failing even after the CSS output was correct:
```text
AssertionError: expected '--tint-fill: rgba(31, 95, 69, 0.12);' to match
/--tint-fill:\s*rgba(31, 95, 69, 0.12)/
```

## Root cause
- The helper built a pattern from the expected value: `new RegExp(`${name}:\\s*${value}`)`.
- In a regex, `(` `)` make a group and `.` matches any character. So `rgba(31, 95, 69, 0.12)` matched `rgba31, 95, 69, 0.12` (no parentheses) and never the real text.
- The test was red for the wrong reason, so a correct implementation looked broken.

## Fix
Before:
```ts
const has = (css: string, name: string, value: string) =>
  expect(css).toMatch(new RegExp(`${name}:\\s*${value}`));
```
After: escape metacharacters:
```ts
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const has = (css: string, name: string, value: string) =>
  expect(css).toMatch(new RegExp(`${escape(name)}:\\s*${escape(value)}`));
```
- [`tokens.test.ts`](../../packages/design-tokens/src/tokens.test.ts) now goes further: it parses declarations and compares whitespace-squashed strings (`squash` / `expectSameValue`), so expected values never pass through a regex.

## How to spot it next time
- Watch for `new RegExp(` with a template literal containing data such as CSS values, URLs, prices or file paths.
- "Expected X to match /X/" where X looks identical → a metacharacter in X.
- TDD habit: when the test first fails, *read* the message. It should say the feature is missing, not that it's present but didn't match.
- Still unescaped: `exact` in [`AppShell.test.tsx`](../../apps/web/src/components/AppShell.test.tsx). It's safe only while names are plain words.

## Guarding test
- [`tokens.test.ts`](../../packages/design-tokens/src/tokens.test.ts) `expectSameValue` also asserts the expected value isn't empty, so an empty expectation can't pass trivially.

## Self-quiz
1. What does `/rgba(1, 2, 3, .5)/` actually match?
2. How would you have caught this helper bug before relying on it?

<details><summary>Answers</summary>

1. Text like `rgba1, 2, 3, X5` (parentheses become a group, `.` matches any one character). It doesn't match the literal `rgba(1, 2, 3, .5)`.
2. Point it at a hand-written string that should match (`"--x: rgba(1, 2, 3, .5)"`) and check it goes green, then at one that shouldn't and check it goes red.
</details>
