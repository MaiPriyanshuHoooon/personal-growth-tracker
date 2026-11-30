# 062 SSE relay: NDJSON in, Server-Sent Events out

⭐ Key: **Pull the first event from the agents stream before you send any bytes. Errors that happen before that point become a normal 429/502/503 problem+json. Errors after it can only go out as an `event: error` frame, because the 200 has already been sent.**

## What it is
- The internal agents service sends NDJSON lines ([058](058-ndjson-streaming-fastapi.md)). The TS API reads them with `AgentsClient.stream()` (an async generator) and writes them back out as SSE frames: `event: delta`, then `event: done` or `event: error`.
- An SSE frame is made of `event: <name>\n`, `data: <one line>\n` and a blank line (`\n\n`). `JSON.stringify` escapes newlines, so each `data:` value stays on a single line.
- The browser can't use `EventSource` here because it only sends GET with no body. Instead it calls `fetch` with a POST, reads the body through `TextDecoderStream` and a `getReader()`, splits on `\n\n` and keeps the last partial block in `buffer`.

## Why we use it here
- The reply appears word by word while auth, the 404 check, the Zod body check and caps still run first, as normal status codes.
- SSE is plain text over HTTP/1.1, so it works on a Vercel function with no WebSocket server, at ₹0.
- The relay sits between the browser and the model, so the TS API stays the only place that stores the reply and records `agent_runs` ([042](042-stateless-services.md)).

## Diagram
```mermaid
sequenceDiagram
  participant B as Browser (fetch POST)
  participant API as Hono /chat/:id/messages
  participant A as Agents /stream
  B->>API: POST {text}
  API->>API: requireUser, 404, Zod, assertUnderCaps
  API->>A: POST (x-internal-token)
  API->>A: await stream.next()  (first event)
  alt fails before first byte
    API-->>B: 429 / 502 / 503 problem+json
  else first event ok
    API-->>B: 200 text/event-stream
    loop each NDJSON line
      A-->>API: {"type":"delta","text":"Hi "}
      API-->>B: event: delta / data: {"text":"Hi "}
    end
    A-->>API: {"type":"done",...}
    API->>API: store reply + ok run (one tx)
    API-->>B: event: done / data: {"messageId":"..."}
  end
  Note over API,B: mid-stream throw → error run, event: error, no model message
```
Lasting picture: [diagrams/062-sse-relay-ndjson-to-browser.excalidraw](diagrams/062-sse-relay-ndjson-to-browser.excalidraw)

## Where it lives in this repo
- [apps/api/src/modules/chat/repo.ts](../apps/api/src/modules/chat/repo.ts): `sendMessage`, which pulls `first` before returning `relay()`
- [apps/api/src/app.ts](../apps/api/src/app.ts): `POST /chat/:id/messages` uses `streamSSE` and `writeSSE`
- [apps/api/src/modules/interview/agents-client.ts](../apps/api/src/modules/interview/agents-client.ts): `stream()`, the NDJSON line reader
- [apps/web/src/lib/api.ts](../apps/web/src/lib/api.ts): `streamChat` and `parseSseBlock`
- Tests: [apps/api/src/chat-routes.test.ts](../apps/api/src/chat-routes.test.ts) ("a mid-stream failure emits an error event…", "an AgentsCapError before the first event…")

## Gotcha
- If the stream ends with no `done` frame, that is still a failure: the client throws "The reply was interrupted". Never treat EOF as success.
- A network chunk can stop in the middle of a frame. Always keep `blocks.pop()` as the new buffer, and never parse a block that has no `\n\n` after it yet.

## Self-quiz
1. Why does `sendMessage` call `await stream.next()` before handing a generator to `streamSSE`?
2. Why can't the web client use `new EventSource(url)`?

<details><summary>Answers</summary>

1. Once `streamSSE` writes its first byte, the status is fixed at 200. Pulling the first event early lets a cap error or "agents down" error still throw and reach `onError` as a 429 or 502.
2. `EventSource` only makes GET requests with no body. We need a POST with a JSON `{text}` body, so we read the SSE ourselves from a `fetch` `ReadableStream`.
</details>
