# E015 · tsc build: rootDir must be set explicitly

⭐ Key: **When `outDir` is set, give `rootDir: "src"` explicitly, so `src/index.ts` emits to `dist/index.js` (what `exports` points at), not `dist/src/index.js`.**

## Symptom
`npm -w packages/contracts run build` (`tsc -p tsconfig.build.json`):
```text
error TS5011: The common source directory of 'tsconfig.build.json' is './src'.
The 'rootDir' setting must be explicitly set to this or another path to adjust your output's file layout.
```
An earlier attempt had already left a stray `dist/src/` behind.

## Root cause
- Without `rootDir`, tsc infers it from the input files, and newer TypeScript refuses to guess when that changes the output layout.
- The inferred root can shift (e.g. a config or test file outside `src` gets included), which moves output to `dist/src/index.js`. Then `exports.default: "./dist/index.js"` points at nothing.

```mermaid
flowchart LR
  I[src/index.ts] -->|rootDir unset, inferred| X["TS5011, or dist/src/index.js<br/>exports.default misses"]
  I -->|rootDir: src| OK[dist/index.js matches exports.default]
```

## Fix
Before ([`packages/contracts/tsconfig.build.json`](../../packages/contracts/tsconfig.build.json)):
```json
"compilerOptions": { "noEmit": false, "outDir": "dist" }
```
After:
```json
"compilerOptions": { "noEmit": false, "outDir": "dist", "rootDir": "src" },
"exclude": ["src/**/*.test.ts"]
```
- Then delete the stray `packages/contracts/dist/src/` so nothing stale is picked up.

## How to spot it next time
- TS5011 = always set `rootDir` with `outDir`.
- Built file at `dist/src/...` instead of `dist/...` = inferred root; check `rootDir` and `include`.

## Guarding test
- [`deploy.test.ts`](../../deploy.test.ts) "contracts runtime export is built JS" pins `exports.default` to `./dist/index.js`, and the contracts `build` step in `buildCommand` fails the Vercel build on TS5011.

## Self-quiz
1. Why does a wrong output folder break the deploy even though the build "succeeds"?
2. Why exclude `*.test.ts` in the build config?

<details><summary>Answers</summary>

1. `exports.default` is a fixed path. If tsc writes `dist/src/index.js`, Node finds no `dist/index.js` and the function throws `ERR_MODULE_NOT_FOUND`.
2. Tests aren't runtime code. Including them ships dead files and can drag test-only imports (vitest) into the type graph of the build.
</details>
