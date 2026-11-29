# E011 · Vercel function hangs on a default-exported Web handler

⭐ Key: **On Vercel's Node runtime, a default-exported function is called as legacy `(req, res)`. Export Web-standard `GET`/`POST`/... instead, with no default export.**

## Symptom
Production `/api/healthz` never answered. No status, no body, the request just hung until curl gave up:
```text
$ curl -sS --max-time 20 https://mypersonalgrowth.vercel.app/api/healthz
/api/healthz       (no status code, no bytes; the smoke-test curl was killed after its timeout)
```

## Root cause
- `handle(app)` from `hono/vercel` returns a Web handler: `(Request) => Response`.
- Vercel's Node runtime sees a **default-exported function** and calls it with the legacy Node signature `(IncomingMessage, ServerResponse)`.
- Hono got a Node request object instead of a `Request`, and nothing ever called `res.end()`. Vercel waited for a response that never came.

```mermaid
flowchart LR
  D["export default handle(app)"] -->|Node runtime: legacy| L["fn(req, res)"]
  L --> H["Hono gets IncomingMessage, returns Response nobody reads"] --> T[res.end never called -> hang]
  N["export const GET = vercelApp.fetch"] -->|Node runtime: Web method export| W["GET(Request)"] --> OK[Response -> 200]
```

## Fix
Before ([`api/index.ts`](../../api/index.ts)):
```ts
import { handle } from "hono/vercel";
import { vercelApp } from "../apps/api/src/vercel.js";

export default handle(vercelApp);
```
After (commit `55225a5`):
```ts
import { vercelApp } from "../apps/api/src/vercel.js";

export const GET = vercelApp.fetch;
export const POST = vercelApp.fetch;
export const PUT = vercelApp.fetch;
export const PATCH = vercelApp.fetch;
export const DELETE = vercelApp.fetch;
export const OPTIONS = vercelApp.fetch;
```
- Named HTTP-method exports tell Vercel to use the Web `Request`/`Response` signature.
- No default export, so the legacy path can't be picked.

## How to spot it next time
- A timeout with **0 bytes** (not a 500, not a 404) = the function ran but never finished a response. Suspect a handler-signature mismatch.
- Default-exported Web handler outside Next.js or the Edge runtime = this bug.

## Guarding test
[`deploy.test.ts`](../../deploy.test.ts), `describe("web-standard method exports")`:
- `it.each` over `GET POST PUT PATCH DELETE OPTIONS`: each must be an exported function
- `api/index.ts` must have no default export
- `mod.GET(new Request("http://x/api/healthz"))` returns 200 `{ status: "ok" }`

## Self-quiz
1. Why did the request hang instead of erroring?
2. What tells Vercel's Node runtime to pass a Web `Request`?

<details><summary>Answers</summary>

1. Vercel called the function as `(req, res)` and waited for `res.end()`. The Web handler returned a `Response` that nothing read, so `res.end()` never ran.
2. Named HTTP-method exports (`export const GET = ...`). A default-exported function gets the legacy `(req, res)` call.
</details>
