# 045 Calling an internal service safely

⭐ Key: **The TS API calls the agents service with a shared-secret header, a hard 10 s `AbortSignal.timeout`, and a Zod-checked reply. Every failure becomes one of three typed errors, which `onError` maps to a fixed status and a fixed message (upstream 429 → 429, anything else → 502, not configured → 503), so upstream text never reaches the user.**

## What it is
- **Shared secret**: `x-internal-token: INTERNAL_TOKEN` goes in a header, never in the body or a log. The agents service rejects requests without it. Both ends read it from env ([022](022-environment-variables-and-secrets.md)).
- **Timeout**: `signal: AbortSignal.timeout(10_000)`. An abort, DNS failure or reset all land in one `catch` → `AgentsUnavailableError`.
- **Typed errors**: three sibling classes that `extends Error`, each one a different meaning:

| Error | Thrown when | HTTP to user |
|---|---|---|
| `AgentsCapError` | upstream 429, or our own cap ([044](044-daily-usage-caps-in-db.md)) | 429 "Daily AI limit reached" |
| `AgentsUnavailableError` | network/timeout, non-2xx, invalid body | 502 "Bad Gateway" |
| `AgentsNotConfiguredError` | no client and no `AGENTS_URL`/`INTERNAL_TOKEN` | 503 "AI is not configured" |

## Why we use it here
- The agents service is internal only. The shared secret stops the public internet from spending our Gemini quota through it.
- Without a timeout, a hung upstream holds a Vercel function open until the platform kills it, which burns function time and gives the user a vague error.
- Error mapping: the user learns *what kind* of failure happened (retry later vs limit vs setup), never *why* inside (status text, stack, URL, token).
- `fetch` is injected, so tests use a fake and never call the live service.

## Diagram
```mermaid
flowchart LR
  A[repo.runAgent] --> F[fetch + x-internal-token<br/>AbortSignal.timeout 10s]
  F -- throws --> U[AgentsUnavailableError]
  F -- 429 --> CAP[AgentsCapError]
  F -- other non-2xx --> U
  F -- 2xx --> Z{Zod AgentReply}
  Z -- invalid --> U
  Z -- valid --> OK[text, proposals, usage camelCase]
  U & CAP --> E[app.onError] --> P[problem+json 502 / 429<br/>fixed message]
```

## Where it lives in this repo
- [`apps/api/src/modules/interview/agents-client.ts`](../apps/api/src/modules/interview/agents-client.ts): `createHttpAgentsClient`, the error classes, `AgentReply`.
- [`apps/api/src/app.ts`](../apps/api/src/app.ts): builds the client only when `AGENTS_URL` and `INTERNAL_TOKEN` are set; `onError` mapping.
- Tests: [`agents-client.test.ts`](../apps/api/src/modules/interview/agents-client.test.ts) ("never puts the token in the body", "error messages never leak the token", timeout abort), and "agent failures and configuration" in [`interview-routes.test.ts`](../apps/api/src/interview-routes.test.ts).

## Gotcha
- `err.message` such as `agents responded 500` is for us, not the user. `onError` returns its own fixed text. Never pass `err.message` into a response.
- `onError` uses `instanceof`, and order matters only once classes start extending each other. Today they are flat siblings; if a subclass is added, check for it before its parent.

## Self-quiz
1. Why is upstream 429 mapped to 429, but upstream 500 to 502 instead of 500?
2. What does the user see if the agents service hangs for 30 s?

<details><summary>Answers</summary>

1. 429 means "limit reached, try later", which the user can act on. Any other upstream failure is a bad gateway: our server is fine, the one behind it isn't. Passing 500 through would blame our API and might leak upstream detail.
2. After 10 s the `AbortSignal` fires → `AgentsUnavailableError` → 502 "Bad Gateway". An error run is recorded and no messages are saved.
</details>
