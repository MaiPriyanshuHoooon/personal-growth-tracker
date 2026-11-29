# E014 · Runtime import of a TS-source workspace package

⭐ Key: **Vercel's Node runtime can't load `.ts` from `node_modules`. Build `@pgt/contracts` to `dist/` and point `exports.default` there; keep `.ts` behind the `source` condition for local tools.**

## Symptom
`npm test` after `tracks/repo.ts` started using Zod schemas from contracts:
```text
FAIL  deploy.test.ts > vercel function ESM output >
  apps/api/src/modules/tracks/repo.ts has no runtime import of a TS-source workspace package
AssertionError: expected [ { isType: false, specifier: '@pgt/contracts' } ] to deeply equal []
```

## Root cause
- `@pgt/contracts` exported `./src/index.ts` only. The repo needs `Track.parse` etc. at runtime, not just types.
- Vercel compiles our own function files (`api/`, `apps/api/src`) per file, but loads workspace packages from `node_modules` unchanged. Node ESM can't run a `.ts` file there, so the function would crash on its first request, the same failure family as [E004](E004-esm-missing-file-extension.md).
- Vite and Vitest transpile TS anywhere, so every local test passed. The guard caught it before deploy.

```mermaid
flowchart LR
  R[repo.ts imports '@pgt/contracts'] --> B{exports.default}
  B -->|"./src/index.ts"| X[Node on Vercel:<br/>can't load TS -> 500]
  B -->|"./dist/index.js"<br/>built in buildCommand| OK[plain JS -> 200]
  R -->|Vite/Vitest: source condition| TS[src/index.ts, no rebuild]
```

## Fix
Before ([`packages/contracts/package.json`](../../packages/contracts/package.json)):
```json
"exports": { ".": "./src/index.ts" }
```
After:
```json
"exports": {
  ".": {
    "types": "./src/index.ts",
    "source": "./src/index.ts",
    "default": "./dist/index.js"
  }
},
"scripts": { "build": "tsc -p tsconfig.build.json" }
```
- `"customConditions": ["source"]` in [`tsconfig.base.json`](../../tsconfig.base.json), `resolve: { conditions: ["source"] }` in [`apps/web/vite.config.ts`](../../apps/web/vite.config.ts) and [`apps/api/vitest.config.ts`](../../apps/api/vitest.config.ts).
- [`vercel.json`](../../vercel.json) `buildCommand`: `npm run tokens && npm -w packages/contracts run build && npm -w apps/web run build`.
- Verified with a local `vercel build`, then invoking the built function and checking it answered instead of `ERR_MODULE_NOT_FOUND`.
- Concept: [026 package exports conditions](../026-package-exports-conditions.md).

## How to spot it next time
- Works with `npm run dev`/`npm test`, crashes only on Vercel = something resolves to TS outside our compiled files.
- Any `exports` target ending in `.ts` under a non-`types`, non-custom condition is a runtime trap.

## Guarding test
[`deploy.test.ts`](../../deploy.test.ts):
- `tsOnlyWorkspacePackages()` lists `packages/*` whose runtime (`default`) export ends in `.ts`; `it.each` over every function source fails on a non-type import of one
- `describe("vercel.json build")`: "buildCommand builds contracts before the web app" and "contracts runtime export is built JS" (`default === "./dist/index.js"`)

## Self-quiz
1. Why did the guard flag `repo.ts` but not earlier files that already used contracts?
2. Why keep `source` at all instead of always reading `dist/`?

<details><summary>Answers</summary>

1. Earlier files used `import type`, which is erased at compile time. `repo.ts` was the first runtime (value) import.
2. Without it, every contracts edit would need a rebuild before dev and tests see it, and a stale `dist/` would silently test old code.
</details>
