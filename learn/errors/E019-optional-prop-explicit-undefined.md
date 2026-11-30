# E019 · Explicit `undefined` rejected by an optional property

⭐ Key: **With `exactOptionalPropertyTypes: true`, `prop?: number` means "missing or a number", never `undefined`. If a value can be `undefined` (navigator hints, `{ x: undefined }` test cases), type it `prop?: number | undefined`.**

## Symptom
`npm run typecheck` on the scene gating code:
```text
error TS2379: Argument of type '{ hardwareConcurrency: undefined; deviceMemory: undefined; reducedMotion: false; ... }'
is not assignable to parameter of type 'SceneGate' with 'exactOptionalPropertyTypes: true'.
Consider adding 'undefined' to the types of the target's properties.
```

## Root cause
- [`tsconfig.base.json`](../../tsconfig.base.json) sets `exactOptionalPropertyTypes: true`, so "key absent" and "key present with value `undefined`" are different types.
- `SceneGate` declared `hardwareConcurrency?: number`. The "unknown cores and memory" test case spreads `{ hardwareConcurrency: undefined, deviceMemory: undefined }`, and `AppShell` passes `hints.deviceMemory` (`number | undefined`, Chromium-only). Both are "present but `undefined`".

```mermaid
flowchart LR
  V["{ deviceMemory: undefined }"] -->|"to deviceMemory?: number"| X[TS2379]
  V -->|"to deviceMemory?: number | undefined"| OK[compiles]
  A["{ } key missing"] --> OK
```

## Fix
Before ([`gating.ts`](../../apps/web/src/scenes/gating.ts)):
```ts
hardwareConcurrency?: number;
deviceMemory?: number;
```
After:
```ts
hardwareConcurrency?: number | undefined;
deviceMemory?: number | undefined;
```
- `sceneMode` already checks `!== undefined` before comparing, so no logic change.

## How to spot it next time
- The pattern (second time, after [E013](E013-pglite-db-not-assignable-pgdatabase.md)): **TS2379 + "with 'exactOptionalPropertyTypes: true'"**. Read the source type: if it has `key: undefined`, the target's optional prop needs `| undefined`. If it doesn't (E013), the flag is a red herring; look at generics.
- Any value read from optional browser APIs (`navigator.deviceMemory`, `connection?.saveData`) or forwarded from another optional field will be `T | undefined`.
- Alternative when you don't own the type: build the object conditionally (`...(x !== undefined && { x })`) so the key is truly absent.

## Guarding test
- [`gating.test.ts`](../../apps/web/src/scenes/gating.test.ts) case `"unknown cores and memory"` passes explicit `undefined`s, so `npm run typecheck` fails again if `| undefined` is removed; it also asserts the result is `"animated"`.

## Self-quiz
1. With the flag on, which of `{}` and `{ x: undefined }` fits `{ x?: number }`?
2. Why not just drop `exactOptionalPropertyTypes`?

<details><summary>Answers</summary>

1. Only `{}`. `{ x: undefined }` needs `x?: number | undefined`.
2. It catches real bugs where "set to undefined" and "not set" behave differently (e.g. spreading `{ x: undefined }` over defaults wipes the default). Opting in per property keeps that safety everywhere else.
</details>
