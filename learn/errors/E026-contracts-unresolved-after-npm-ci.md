# E026 · `Failed to resolve entry for package "@pgt/contracts"` after `npm ci`

⭐ Key: **`npm ci` wipes and reinstalls `node_modules` but builds nothing, and contracts `dist/` is gitignored. Api tests resolve `@pgt/contracts` to `dist/index.js`, so run `npm -w packages/contracts run build` before `npm test`.**

## Symptom
`npm ci && npm test` (Vitest, api project):
```text
Error: Failed to resolve entry for package "@pgt/contracts". The package may have incorrect main/module/exports specified in its package.json.
```

## Root cause
- Contracts export `default: "./dist/index.js"` ([E014](E014-ts-source-workspace-package-at-runtime.md)); the api tests load that, not `src` ([E022](E022-api-tests-read-stale-contracts-dist.md)).
- `dist/` is gitignored and nothing in `npm ci` builds it, so in a clean environment (CI, cloud session, fresh clone) the file is missing. Same family as [E021](E021-contracts-dist-missing-fresh-worktree.md) (fresh worktree).

## Fix
Before:
```sh
npm ci && npm test
```
After:
```sh
npm ci && npm -w packages/contracts run build && npm test
```

## How to spot it next time
- "Failed to resolve entry" naming an `@pgt/*` workspace package = its build output is missing, not a broken `package.json`.
- `ls packages/contracts/dist/index.js` fails.
- If the error is instead `Cannot read properties of undefined (reading 'parse')`, `dist` exists but is stale ([E022](E022-api-tests-read-stale-contracts-dist.md)): same fix.

## Guarding test
- [`deploy.test.ts`](../../deploy.test.ts) "contracts runtime export is built JS" pins `default === "./dist/index.js"`, and "buildCommand builds contracts before the web app" keeps Vercel building it.
- No test can prove a local checkout was built; the guard is the setup step. Debt in [`docs/tech-debt.md`](../../docs/tech-debt.md).

## Self-quiz
1. Why does `npm run typecheck` pass while this error appears?
2. What's the difference between this error and E022?

<details><summary>Answers</summary>

1. `tsc` reads contracts through `types` → `src/index.ts`; only the api test runtime needs `dist/index.js`.
2. Here `dist` is missing, so the package can't resolve at all. In E022 `dist` exists but is old, so a new export is `undefined`.
</details>
