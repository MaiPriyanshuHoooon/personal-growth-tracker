# 026 package.json `exports` conditions

⭐ Key: **One import, different files per tool: `types` and `source` point at `.ts` for the editor, Vite and Vitest; `default` points at built `dist/*.js` for Node on Vercel, which can't run TS from `node_modules`.**

## What it is
- `exports` maps an import path (`"."` = `@pgt/contracts`) to files. A nested object picks a file by **condition**, and the resolver takes the **first key it recognises**, top to bottom.
- Built-in conditions: `types` (TypeScript), `import`/`require`, `node`, `default` (fallback, always matches). Anything else is a **custom condition** a tool must opt into.
- `source` is our custom one. TS opts in with `customConditions`, Vite/Vitest with `resolve.conditions`. Plain Node doesn't know it, so it falls through to `default`.

## Why we use it here
- Dev and tests read live TS: edit a Zod schema in contracts and the web app/tests see it with no rebuild.
- Vercel's function runtime is plain Node ESM. It compiles our own `api/` + `apps/api/src` files, but loads `@pgt/contracts` from `node_modules` as-is, so a `.ts` target crashes (same family as [E004](errors/E004-esm-missing-file-extension.md)). `default → dist/index.js` fixes that.
- `buildCommand` builds contracts before the web app, so `dist/` exists at deploy time.

## Diagram
```mermaid
flowchart TD
  I["import { Track } from '@pgt/contracts'"] --> R{who resolves?}
  R -->|tsc, editor<br/>types| TS[src/index.ts]
  R -->|Vite, Vitest<br/>conditions: source| TS
  R -->|Node on Vercel<br/>no custom conditions| D[dist/index.js<br/>built by tsc -p tsconfig.build.json]
```

## Where it lives in this repo
- [`packages/contracts/package.json`](../packages/contracts/package.json): `types` / `source` → `./src/index.ts`, `default` → `./dist/index.js`, `build` script
- [`packages/contracts/tsconfig.build.json`](../packages/contracts/tsconfig.build.json): `outDir: dist`, `rootDir: src`, tests excluded
- [`tsconfig.base.json`](../tsconfig.base.json): `"customConditions": ["source"]` (needs `moduleResolution: Bundler`)
- [`apps/web/vite.config.ts`](../apps/web/vite.config.ts), [`apps/api/vitest.config.ts`](../apps/api/vitest.config.ts): `resolve: { conditions: ["source"] }`
- [`vercel.json`](../vercel.json): `buildCommand` runs `npm -w packages/contracts run build` before the web build

## Gotcha
- Key order matters. Put `default` last; anything after it is never reached. `types` goes first.
- Locally everything passes even if `dist/` is stale or missing, because every local tool takes `source`. Only Node without conditions (Vercel) uses `dist`, so test with `vercel build` before trusting a deploy.

## Self-quiz
1. Why doesn't Vercel pick `source` even though it's listed before `default`?
2. What breaks if `buildCommand` drops the contracts build step?

<details><summary>Answers</summary>

1. `source` is a custom condition. Node only matches conditions it was told about (`node`, `import`, `default`, ...), so it skips `source` and lands on `default`.
2. `dist/index.js` doesn't exist on Vercel, so the function throws `ERR_MODULE_NOT_FOUND` on its first import of `@pgt/contracts`. `deploy.test.ts` guards the order.
</details>
