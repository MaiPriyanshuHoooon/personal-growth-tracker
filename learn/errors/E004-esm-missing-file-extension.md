# E004 · ESM import missing its file extension

⭐ Key: **Node ESM never guesses extensions. Write `./x.js` in TS source. Bundler resolution maps it to `x.ts` locally, and it stays correct after compile.**

## Symptom
Worked locally (Vite/Vitest resolve anything). On Vercel `/api/healthz` returned `500 FUNCTION_INVOCATION_FAILED`, and `vercel logs` showed:
```text
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/var/task/apps/api/src/vercel'
imported from /var/task/api/[[...route]].js
```

## Root cause
- Vercel compiles each TS file to its own ESM `.js` without bundling, and keeps the import specifiers exactly as written.
- `from "../apps/api/src/vercel"` stays extensionless. Node ESM looks for that exact path, finds no file, and throws.
- Vite, Vitest and tsx all resolve extensionless imports, so nothing failed until deploy.

```mermaid
flowchart LR
  S["route.ts: from '../src/vercel'"] -->|vercel tsc, per file| J["route.js: from '../src/vercel'"]
  J -->|Node ESM, exact path| E[ERR_MODULE_NOT_FOUND -> 500]
  S2["route.ts: from '../src/vercel.js'"] -->|compile| J2["route.js: '../src/vercel.js'"] --> OK[file exists -> 200]
```

## Fix
Before (`api/[[...route]].ts`, now [`api/index.ts`](../../api/index.ts) after E012, and the same in `apps/api/src/*.ts`):
```ts
import { vercelApp } from "../apps/api/src/vercel";
```
After:
```ts
import { vercelApp } from "../apps/api/src/vercel.js";
```
- `"moduleResolution": "Bundler"` ([`tsconfig.base.json`](../../tsconfig.base.json)) maps `.js` to the `.ts` source, so typecheck and editor jumps still work.
- Debugged with `vercel logs <url>` for the real stack, and a local `vercel build` to reproduce the output in `.vercel/output` (see [E010](E010-lint-scanning-build-output.md)).

## How to spot it next time
- `ERR_MODULE_NOT_FOUND` for a path with no extension = this bug.
- Fine locally but 500 only on deploy: suspect compile-time differences, so check function logs first.
- Related: a runtime import of a TS-source workspace package (`exports` → `.ts`) fails the same way.

## Guarding test
[`deploy.test.ts`](../../deploy.test.ts), `describe("vercel function ESM output")`:
- scans every non-test file in `api/**` and `apps/api/src/**`; any relative specifier without `.js` fails
- also fails on runtime imports of TS-only workspace packages (except the local-only `server.ts`)

## Self-quiz
1. Why write `.js` when the file on disk is `.ts`?
2. Why did every local test pass?

<details><summary>Answers</summary>

1. The specifier is copied unchanged into the compiled output, where the file *is* `.js`. Bundler resolution maps `.js` back to `.ts` at dev time.
2. Vite/Vitest resolve imports themselves and add extensions. Only raw Node ESM on Vercel uses the strict rules.
</details>
