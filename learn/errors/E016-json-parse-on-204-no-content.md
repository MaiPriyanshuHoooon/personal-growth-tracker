# E016 · `response.json()` on a 204 No Content

⭐ Key: **A 204 has no body, so check `response.status === 204` before calling `response.json()`.**

## Symptom
`deleteTrack` resolving on `DELETE /api/tracks/:id` → 204 would throw:
```text
SyntaxError: Unexpected end of JSON input
```
Caught while making `deleteTrack resolves with nothing on 204` pass, before it reached production.

## Root cause
- `payloadOf` in [`apps/web/src/lib/api.ts`](../../apps/web/src/lib/api.ts) called `response.json()` for every `response.ok`.
- `ok` is true for all 2xx, including 204, whose body is empty. Parsing an empty string as JSON throws.

```mermaid
flowchart LR
  R[response.ok] -->|status 204| E[json() on empty body → SyntaxError]
  R -->|guard 204 first| V[return undefined]
  R -->|200 / 201| J[response.json()]
```

## Fix
In `payloadOf`, return `undefined` when `response.status === 204`, then parse JSON for other OK responses.

## Spot it next time
- Any new endpoint that returns 204 (DELETE, some PUTs) and a shared client helper that always parses JSON.

## Guard
`apps/web/src/lib/api.test.ts` → "deleteTrack resolves with nothing on 204".
