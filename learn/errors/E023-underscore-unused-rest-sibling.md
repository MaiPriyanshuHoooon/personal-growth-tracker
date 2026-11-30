# E023 · `'_first' is defined but never used` despite the underscore

⭐ Key: **In this repo's ESLint config the `_` prefix means nothing. `@typescript-eslint/no-unused-vars` runs with defaults: no `varsIgnorePattern`, `ignoreRestSiblings: false`. A destructured binding you only take so you can `...rest` the others is still "unused". Restructure instead of renaming.**

## Symptom
`npm run lint` (pre-commit hook) during M2 planning:
```text
'_first' is defined but never used  @typescript-eslint/no-unused-vars
```

## Root cause
- [`eslint.config.js`](../../eslint.config.js) is just `tseslint.configs.recommended`, which turns on `no-unused-vars` with no options.
- Defaults: `vars: "all"` (every unused variable is flagged, whatever its name), `args: "after-used"`, `ignoreRestSiblings: false`.
- So `const [_first, ...rest] = xs` (or `const { a: _first, ...rest } = obj`) flags `_first`. The underscore convention only works if a config sets `varsIgnorePattern: "^_"`, and ours doesn't.
- Why `_label` in tests is fine: it's a function **argument** before a used one (`async (_label, today, missed) =>`), and `args: "after-used"` allows that. The name has nothing to do with it.

```mermaid
flowchart TD
  B["binding unused"] --> K{kind?}
  K -->|"arg before a used arg"| OK1["allowed: after-used"]
  K -->|"destructured var / rest sibling"| E["error: no varsIgnorePattern,<br/>ignoreRestSiblings false"]
  E --> F["restructure: slice, or pick fields, or use the value"]
```

## Fix
Before (the pattern that failed):
```ts
const [_first, ...rest] = items;
```
After (say what you mean, no throwaway binding):
```ts
const rest = items.slice(1);
```
Object version, as in [`roadmap.ts`](../../apps/api/src/modules/planning/domain/roadmap.ts) `PHASES.map(({ weeks: count, ...phase }) => …)` and [`planning/index.ts`](../../apps/api/src/modules/planning/index.ts) `({ phaseNumber, ...week })`: the split-off field is actually **used**, so the rest destructure is legit.
- We didn't loosen the rule (`varsIgnorePattern`, `ignoreRestSiblings: true`). One config-wide exemption to save one line isn't worth it, and dead bindings stay visible.

## How to spot it next time
- You type `_` to silence an unused warning → check that the config actually has an ignore pattern (`grep -n IgnorePattern eslint.config.js`). Here it doesn't.
- A destructured binding that exists only to be dropped means there's a clearer expression for it (`slice`, an explicit pick, `Object.fromEntries(...filter)`).

## Guarding test
- `npm run lint` in [`.githooks/pre-commit`](../../.githooks/pre-commit) and CI. The rule itself is the guard, so the commit can't land with the unused binding.

## Self-quiz
1. Why does `(_label, body) => …` in `plan-routes.test.ts` pass lint while `const [_first, ...rest]` fails?
2. What two config options would make the underscore work, and why don't we add them?

<details><summary>Answers</summary>

1. `_label` is an argument before a used one, which `args: "after-used"` allows. `_first` is a variable, and `vars: "all"` with no ignore pattern flags it whatever it's called.
2. `varsIgnorePattern: "^_"` (or `ignoreRestSiblings: true` for object rest). We skip them because restructuring is clearer and keeps every unused binding visible to lint.
</details>
