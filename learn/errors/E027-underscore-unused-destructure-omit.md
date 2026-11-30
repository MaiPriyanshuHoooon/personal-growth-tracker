# E027 · `'_agent' is assigned a value but never used` when omitting a key

⭐ Key: **Same family as [E023](E023-underscore-unused-rest-sibling.md). Our ESLint config doesn't treat `_` as "ignore me", so `const { agent: _agent, ...rest } = obj` fails lint. To drop a key, copy the object and `delete` the key.**

## Symptom
`npm run lint` (pre-commit) during M4, in `packages/contracts/src/guitar.test.ts:295`:
```text
'_agent' is assigned a value but never used  @typescript-eslint/no-unused-vars
```

## Root cause
- [`eslint.config.js`](../../eslint.config.js) uses `tseslint.configs.recommended` with the rule's defaults: no `varsIgnorePattern` and `ignoreRestSiblings: false`.
- Renaming the key to `_agent` while destructuring creates a variable that is never read. The underscore only silences lint when the config says so, and ours doesn't.

## Fix
Before:
```ts
const { agent: _agent, ...withoutAgent } = planProposalJson;
expect(Proposal.parse(withoutAgent).agent).toBe("interviewer");
```
After:
```ts
const withoutAgent: Record<string, unknown> = { ...planProposalJson };
delete withoutAgent.agent;
expect(Proposal.parse(withoutAgent).agent).toBe("interviewer");
```
- The `Record<string, unknown>` type lets `delete` work on a key that is required in the inferred type (otherwise TS2790). The spread keeps the shared fixture untouched.

## How to spot it next time
- If you write `_something` in a destructure just to drop a key, you will hit E023/E027. Use spread then `delete`, or build the object without the key in the first place.
- `grep -n IgnorePattern eslint.config.js` returns nothing, so no binding name is exempt.

## Guarding test
- `npm run lint` in [`.githooks/pre-commit`](../../.githooks/pre-commit) and CI. The test "defaults a missing agent to interviewer" in [`guitar.test.ts`](../../packages/contracts/src/guitar.test.ts) uses the fixed form.

## Self-quiz
1. Why does `delete` need the `Record<string, unknown>` annotation?
2. Would turning on `ignoreRestSiblings: true` have fixed this exact line?

<details><summary>Answers</summary>

1. The spread copy keeps the fixture's inferred type, where `agent` is required. TS forbids deleting a required property (TS2790). Widening the copy to `Record<string, unknown>` allows it.
2. Yes, because `_agent` is a rest sibling. We keep the rule strict so unused bindings stay visible, and only this line needed the change (see E023).
</details>
