# 058 NDJSON streaming from FastAPI

⭐ Key: **Do every check that can fail (auth, unknown agent, daily cap) before the first byte goes out. Once a `StreamingResponse` starts, the status is already 200 and you can't turn it into a 429.**

## What it is
- NDJSON is one JSON object per line, ending in `\n` (`application/x-ndjson`). The reader splits on newlines and parses each line as soon as it arrives.
- The agents service sends `{"type":"delta","text":…}` lines, then exactly one `{"type":"done", text, proposals, refused_tools, usage}`.
- `re.findall(r"\S+\s*|\s+", text)` splits text into word-plus-trailing-space chunks. Leading and trailing spaces and newlines are kept, so `"".join(deltas) == text` always holds.

## Why we use it here
- Chat text shows up a bit at a time. The TS API turns the lines into SSE `delta`/`done` events for the browser (M6 spec).
- NDJSON is easier to make than SSE from Python, and easier for the TS side to parse with a line reader.
- `execute()` runs before `StreamingResponse(...)` is built. A 401, 404 or 429 then comes back as a normal JSON error with no NDJSON content type.

## Diagram
```mermaid
sequenceDiagram
  participant API as TS API
  participant A as FastAPI /stream
  API->>A: POST + x-internal-token
  A->>A: token, agent lookup, caps, run_turn
  alt cap reached
    A-->>API: 429 JSON (no stream)
  else ok
    A-->>API: 200 application/x-ndjson
    A-->>API: {"type":"delta","text":"Hello "}
    A-->>API: {"type":"delta","text":"there"}
    A-->>API: {"type":"done",...usage}
  end
```

## Where it lives in this repo
- [apps/agents/agents_svc/app.py](../apps/agents/agents_svc/app.py): `ndjson_lines`, `stream`
- [apps/agents/tests/test_app.py](../apps/agents/tests/test_app.py): `test_stream_emits_deltas_then_one_done`, `test_cap_reached_returns_429_without_model_call`
- Spec: [docs/specs/m6-chat-agents.md](../docs/specs/m6-chat-agents.md)

## Gotcha
- For now the model call finishes first and then the result is chunked, so time to first byte is the full model time. True token streaming would need the gateway to yield tokens, and any error after that would have to be sent as an `error` line, not a status code.
- `\S+\s*` on its own drops leading whitespace. The `|\s+` branch is what keeps it.

## Self-quiz
1. Why call `execute()` before building the `StreamingResponse`?
2. Reply `"  Hi  there "`: what deltas come out?

<details><summary>Answers</summary>

1. Headers (and the 200) go out with the first byte. A cap or unknown-agent error raised inside the generator can't become a 429 or 404 any more.
2. `"  "`, `"Hi  "`, `"there "`. Joined, they give back the original text exactly.
</details>
