# E001 · PORT env collision

⭐ Key: **A generic env name like `PORT` belongs to whoever launches you. Give each process its own name (`API_PORT`) and parse it.**

## Symptom
- Preview tool (`.claude/launch.json`, port 5173) started `npm run dev` with `PORT=5173` in the env.
- API read `process.env.PORT`, took 5173 first. Vite saw 5173 busy, fell back to 5174.
- Browser on 5173 got the API, not the app:
```text
{"type":"about:blank","title":"Not Found","status":404}
```

## Root cause
- Env vars are inherited by every child process. One shared `PORT` reached both the API and Vite.
- The API and Vite raced for the same port. The API won, and Vite quietly moved to another one.

```mermaid
flowchart LR
  P[preview tool PORT=5173] --> D[npm run dev]
  D --> A[api: process.env.PORT -> 5173]
  D --> V[vite: 5173 busy -> 5174]
  B[browser :5173] --> A --> X[404 JSON]
```

## Fix
Before (`apps/api/src/server.ts`):
```ts
serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 8787) });
```
After: a dedicated name, validated with zod in [`packages/contracts/src/index.ts`](../../packages/contracts/src/index.ts):
```ts
export const ApiEnv = z.object({
  API_PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  HOST: z.string().min(1).default("127.0.0.1"),
});
// server.ts
const { API_PORT, HOST } = ApiEnv.parse(process.env);
serve({ fetch: app.fetch, port: API_PORT, hostname: HOST });
```
- Vite's `/api` proxy targets `localhost:8787` ([`apps/web/vite.config.ts`](../../apps/web/vite.config.ts)), so the default has to stay in sync.

## How to spot it next time
- The dev server logs "Port 5173 is in use, trying another one".
- The page shows JSON or the wrong app on the expected port.
- Grep for bare `process.env.PORT` and other generic names (`HOST`, `NODE_ENV` used as a port flag).

## Guarding test
- Schema: [`ApiEnv`](../../packages/contracts/src/index.ts). A bad `API_PORT` throws at boot instead of binding somewhere random.
- `PORT` no longer appears in [`apps/api/src/server.ts`](../../apps/api/src/server.ts).

## Self-quiz
1. Why didn't the API just ignore `PORT=5173`?
2. What does `z.coerce.number()` add over `Number(process.env.X)`?

<details><summary>Answers</summary>

1. Child processes inherit the parent's env, and the API read the generic `PORT` that the preview tool had set for Vite.
2. Validation. `Number("abc")` is `NaN` and `Number("")` is `0`, and both get through. Zod rejects anything that isn't an integer in 1–65535 and stops at boot.
</details>
