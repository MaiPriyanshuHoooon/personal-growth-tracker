# 042 Stateless services: the caller sends the history

⭐ Key: **The agents service keeps nothing between requests. The TS API loads the interview history from Neon and sends it with every turn, and the TS API owns the daily AI caps, so a serverless cold start can't lose a conversation or reset a limit.**

## What it is
- **Stateful**: the service remembers sessions in memory (the old `sessions` dict). Works on one long-running process only.
- **Stateless**: each request carries everything it needs (`history` ≤ 60 items, `message`); the response returns `text`, `proposals`, `usage`. Any instance can answer any request.
- **State lives in the database**, owned by the caller: `mock_messages` for history, `agent_runs` for usage and caps.

## Why we use it here
- Vercel functions are cold-started, run as several instances and get recycled ([021](021-serverless-functions-vercel.md)). In-memory sessions and counters vanish or split between instances.
- An in-memory cap reset on every cold start = a free-quota leak. Counting from `agent_runs` per IST day is durable.
- Easier tests: no fixture setup order; one request in, one answer out.

## Diagram
```mermaid
sequenceDiagram
  participant A as TS API
  participant DB as Neon
  participant G as agents (stateless)
  A->>DB: caps check (agent_runs today) + load history
  A->>G: POST /internal/agents/interviewer/turn {history, message}
  G-->>A: text, proposals, usage
  A->>DB: save messages, agent_run, pending proposals
```
Lasting picture: [`diagrams/042-stateless-services.excalidraw`](diagrams/042-stateless-services.excalidraw).

## Where it lives in this repo
- [`apps/agents/agents_svc/app.py`](../apps/agents/agents_svc/app.py): `TurnRequest.history` (Pydantic, `extra="forbid"`, max 60), `usage` in the reply.
- [`apps/agents/agents_svc/runner.py`](../apps/agents/agents_svc/runner.py): `HistoryItem` (role `user|model` only), user text wrapped in `<data>` ([037](037-tool-allowlist-and-proposals.md)).
- Tests: [`apps/agents/tests/test_app.py`](../apps/agents/tests/test_app.py) "service keeps no state between requests", history order and validation tables.
- Caller side (caps, history load): [`apps/api/src/modules/interview/repo.ts`](../apps/api/src/modules/interview/repo.ts), see [044](044-daily-usage-caps-in-db.md) and [045](045-calling-internal-service-safely.md).

## Gotcha
- History from the client is untrusted: only `user`/`model` roles are accepted (a `system` item → 422), and user turns are re-escaped every time.
- Payload grows each turn; the 60-item cap bounds tokens. Trim older turns on the caller side, not in the agent.

## Self-quiz
1. Why can't the agents service keep its own daily request counter on Vercel?
2. What stops a caller from smuggling a new system prompt through `history`?

<details><summary>Answers</summary>

1. Each cold start or extra instance starts at zero, so the cap resets or splits. Counting from `agent_runs` in Postgres sees every run.
2. `HistoryItem.role` is `Literal["user", "model"]` with `extra="forbid"`, so `system`/`tool` roles get 422; user text is also escaped inside `<data>`.
</details>
