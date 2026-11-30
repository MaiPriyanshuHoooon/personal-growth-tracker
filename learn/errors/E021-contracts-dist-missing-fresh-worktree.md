# E021 · `@pgt/contracts` entry not found in a fresh worktree

⭐ Key: **`dist/` is gitignored, so a fresh checkout or worktree has no `packages/contracts/dist/index.js`, and the api tests resolve contracts to exactly that file. Run `npm run build` once after cloning or creating a worktree.**

## Symptom
`npm test` in a new `.claude/worktrees/...` checkout:
```text
Error: Failed to resolve entry for package "@pgt/contracts". The package may have incorrect main/module/exports specified in its package.json.
```

## Root cause
- [`packages/contracts/package.json`](../../packages/contracts/package.json) exports `default: "./dist/index.js"` for runtime ([E014](E014-ts-source-workspace-package-at-runtime.md)).
- The api project runs in Vitest's Node environment and resolves contracts through `default`, not `source`. See [E022](E022-api-tests-read-stale-contracts-dist.md) for why.
- `.gitignore` has `dist/`, and `git worktree add` copies only tracked files. The target file doesn't exist, so Vite can't resolve the package at all.

```mermaid
flowchart LR
  WT[fresh worktree] --> NM["no packages/contracts/dist"]
  T[api test imports '@pgt/contracts'] --> EX{"exports default<br/>./dist/index.js"}
  EX --> NM --> E[Failed to resolve entry]
  B[npm run build] --> D[dist/index.js exists] --> OK[tests resolve]
```

## Fix
Before:
```sh
git worktree add ../wt feature && cd ../wt && npm ci && npm test
```
After:
```sh
git worktree add ../wt feature && cd ../wt && npm ci && npm run build && npm test
```
- Root `build` = `npm run tokens && npm -ws --if-present run build`, which builds contracts to `dist/` (plus tokens and the web app).

## How to spot it next time
- "Failed to resolve entry for package" naming a workspace package (`@pgt/*`), not an npm dependency, means its build output is missing.
- `ls packages/contracts/dist` is empty or missing.
- It happens only in new checkouts. Main works because its `dist/` is left over from an earlier build.

## Guarding test
- [`deploy.test.ts`](../../deploy.test.ts) "contracts runtime export is built JS" pins `default === "./dist/index.js"`, so the build step stays required on purpose.
- No test can check that a checkout was built. The guard is the setup step: `npm ci && npm run build`. The related debt (api tests read `dist`) is logged in [`docs/tech-debt.md`](../../docs/tech-debt.md). Making it automatic would mean a `postinstall` build, or the `source` condition for the api Vitest `ssr` environment.

## Self-quiz
1. Why does main pass while a new worktree of the same commit fails?
2. Which single command fixes it, and what does it build?

<details><summary>Answers</summary>

1. `dist/` is gitignored. Main still has one from an earlier build, and a worktree only gets tracked files.
2. `npm run build`: design tokens first, then every workspace's `build`, including `tsc -p tsconfig.build.json` for contracts → `dist/index.js`.
</details>
