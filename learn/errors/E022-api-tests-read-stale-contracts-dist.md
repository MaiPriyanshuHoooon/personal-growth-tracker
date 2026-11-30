# E022 · `PlanResponse.parse` is undefined in api tests (stale contracts `dist`)

⭐ Key: **The api tests import `@pgt/contracts` from the built `dist/`, not `src/`. A schema just added to `src/index.ts` (`PlanResponse`) is `undefined` until you run `npm -w packages/contracts run build`.**

## Symptom
`npm test` after adding `PlanResponse` to contracts and using it in `planning/index.ts`:
```text
TypeError: Cannot read properties of undefined (reading 'parse')
```
It throws at `PlanResponse.parse(...)` in `getPlan`. Typecheck passes and web tests pass.

## Root cause
- `tsc` and the web tests read `src/index.ts` (through the `types` / `source` conditions), so they see the new export.
- [`apps/api/vitest.config.ts`](../../apps/api/vitest.config.ts) sets `resolve: { conditions: ["source"] }`, but the api tests still loaded contracts through `default` → `dist/index.js`. The likely reason: since Vite 6, top-level `resolve.conditions` applies to the client environment, and web runs in jsdom (client) while api runs in Node (the SSR environment, which reads `ssr.resolve.conditions`).
- The old `dist/` was built before `PlanResponse` existed. Vitest rewrites `import { PlanResponse }` into a property read on the module object (`__vi_import_0__.PlanResponse`), so a missing export is `undefined` instead of a link-time `SyntaxError`, and the crash only shows up at `.parse`.
- This is the same family as [E014](E014-ts-source-workspace-package-at-runtime.md) (TS for tools, built JS for runtime) and [E021](E021-contracts-dist-missing-fresh-worktree.md) (no `dist` at all).

```mermaid
flowchart LR
  SRC["contracts/src/index.ts<br/>has PlanResponse"] -->|types, source| TC[tsc + web tests OK]
  DIST["contracts/dist/index.js<br/>built earlier, no PlanResponse"] -->|default| API[api tests in Node env]
  API --> X["PlanResponse === undefined<br/>.parse -> TypeError"]
  RB[npm -w packages/contracts run build] --> DIST
```

## Fix
Before:
```sh
npm test
```
After:
```sh
npm -w packages/contracts run build && npm test
```
- No code change needed. `planning/index.ts` was already correct.
- Logged in [`docs/tech-debt.md`](../../docs/tech-debt.md): "Tests in `apps/api` resolve `@pgt/contracts` from `dist`…". Candidate fix: `ssr: { resolve: { conditions: ["source"] } }` in the api Vitest config. Check it doesn't hide the E014 runtime trap that `deploy.test.ts` guards.

## How to spot it next time
- `Cannot read properties of undefined (reading 'parse')` (or `.safeParse`, `.shape`) on a contracts schema that typechecks fine = stale `dist`.
- Check: `grep -c PlanResponse packages/contracts/dist/index.js` → `0`.
- The trigger is any commit that adds or renames an export in `packages/contracts/src`.

## Guarding test
- [`apps/api/src/plan-routes.test.ts`](../../apps/api/src/plan-routes.test.ts) and [`apps/api/src/modules/planning/planning.test.ts`](../../apps/api/src/modules/planning/planning.test.ts) "returns phases, weeks, checkpoints and progress": both run `PlanResponse.parse` against the real build. A stale `dist` fails them loudly instead of shipping.
- [`deploy.test.ts`](../../deploy.test.ts) "buildCommand builds contracts before the web app" makes sure Vercel always rebuilds `dist`, so production can't be stale.

## Self-quiz
1. Why does `npm run typecheck` pass while the api test crashes?
2. Why does the error say "reading 'parse'" instead of "PlanResponse is not exported"?

<details><summary>Answers</summary>

1. `tsc` resolves contracts through `types` → `src/index.ts`, which has `PlanResponse`. The api test at runtime loads `default` → the old `dist/index.js`, which doesn't.
2. Vitest turns the named import into a property read on the module object, so the import itself doesn't fail and just gives `undefined`. The first property access on it (`.parse`) is what throws. Plain Node ESM would fail earlier with "does not provide an export named".
</details>
