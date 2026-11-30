# E031 · Default parameter swallowed an explicit `undefined`

⭐ Key: **In JS a default parameter applies to a missing argument and also to an explicit `undefined`. `setup(undefined)` with `setup = async (aiLimits = LIMITS)` still used LIMITS, so the "env defaults" test could never pass.**

## Symptom
```text
AssertionError: expected { requests: 50, tokens: 100000 } to deeply equal { requests: 40, tokens: 200000 }
- Expected: { "requests": 40, "tokens": 200000 }
+ Received: { "requests": 50, "tokens": 100000 }
```

## Root cause
- `beforeEach` called `setup()`, and the env test called `setup(undefined)` to mean "no limits, use the env fallback".
- Both get the default `LIMITS`, so `createTestApp` always got `aiLimits` and `limitsFromEnv` never ran.

## Fix
Before:
```ts
const setup = async (aiLimits = LIMITS) => {
  ctx = await createTestApp({ now: () => clock, agents, aiLimits });
};
beforeEach(async () => { await setup(); });
```
After:
```ts
const setup = async (aiLimits?: typeof LIMITS) => {
  ctx = await createTestApp({ now: () => clock, agents, ...(aiLimits ? { aiLimits } : {}) });
};
beforeEach(async () => { await setup(LIMITS); });
```
- Conditional spread keeps the key out entirely ([E019](E019-optional-prop-explicit-undefined.md), `exactOptionalPropertyTypes`).

## How to spot it next time
- A test that passes `undefined` on purpose to a parameter with a default is testing nothing. Use `?:` and pass the default explicitly where you call it.
- If a "fallback" test shows the fixture's values, the fallback branch never ran.

## Guarding test
- "without aiLimits reports the env defaults" in [apps/api/src/ai-usage-routes.test.ts](../../apps/api/src/ai-usage-routes.test.ts)

## Self-quiz
1. `f = (x = 1) => x`. What do `f(undefined)` and `f(null)` return?
2. Why spread `...(aiLimits ? { aiLimits } : {})` and not just pass `aiLimits`?

<details><summary>Answers</summary>

1. `1` and `null`. Only `undefined` triggers the default.
2. With `exactOptionalPropertyTypes`, `aiLimits: undefined` isn't allowed for `aiLimits?:`. Leaving the key out lets `options.aiLimits ?? limitsFromEnv(...)` fall back.
</details>
