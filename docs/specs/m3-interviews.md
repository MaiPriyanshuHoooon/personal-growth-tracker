# M3 Interviews: TS API ↔ agents, mock sessions, proposals

## Shape
```mermaid
sequenceDiagram
  participant W as Web (Practice)
  participant A as TS API (Hono)
  participant DB as Neon
  participant G as agents (FastAPI, stateless)
  W->>A: POST /interviews/:id/turn {message}
  A->>DB: caps check (agent_runs today) + load history
  A->>G: POST /internal/agents/interviewer/turn (x-internal-token, history)
  G-->>A: text, proposals, usage
  A->>DB: save messages, agent_run, proposals (pending)
  A-->>W: reply + pending proposals
  W->>A: POST /proposals/:id/approve
  A->>DB: cards (source mock, scheduleNew) / scorecard
```

## Agents service (stateless)
- `TurnRequest` gains `history: [{role: "user"|"model", text}]` (≤ 60 items, text ≤ 8000) and drops the in-memory sessions dict.
- Response adds `usage: {tokens_in, tokens_out, model}` summed over the turn's model calls.
- Read tools stay static (`get_week_topics`); write tools still only return proposals.
- Vercel entry point `api/agents.py` exposing `app_from_env()` is optional hosting; caps move to the TS side, so cold starts no longer reset them.

## TS API module `interview` (`apps/api/src/modules/interview`)
- `AgentsClient` interface `turn({ agentId, userId, sessionId, history, message }) → { text, proposals, usage }`.
  - `createHttpAgentsClient({ url, token, fetch })` posts JSON with `x-internal-token`, 10 s timeout; non-2xx → `AgentsUnavailableError`.
  - App option `agents?: AgentsClient`; when absent and `AGENTS_URL`/`INTERNAL_TOKEN` unset → routes that need the model return 503 "AI is not configured".
- Caps (pure `domain/caps.ts`): per user per IST day, `AI_DAILY_REQUESTS` default 40 and `AI_DAILY_TOKENS` default 200000, counted from `agent_runs`. Over cap → 429 "Daily AI limit reached", agents not called.
- Tables (migration 0005):
  - `mock_sessions(id, user_id, round_type, week, status active|completed, scorecard jsonb null, created_at, completed_at)`
  - `mock_messages(id, user_id, session_id cascade, role user|model, text, created_at)`
  - `agent_runs(id, user_id, agent, tokens_in, tokens_out, model, status ok|error, created_at)`
  - `proposals(id, user_id, source_session_id null, kind cards|scorecard|plan, payload jsonb, status pending|approved|rejected, created_at, decided_at)`
- Routes (requireUser, userId-scoped, cross-user 404):
  - `POST /interviews {roundType: concept|dsa|system_design|ai|behavioural|full_loop, week 1–34}` → 201 session; first agent turn is sent with a setup message ("Start a {roundType} mock for week {week}.") and its reply stored.
  - `GET /interviews` → sessions newest first. `GET /interviews/:id` → `{ session, messages, proposals }`.
  - `POST /interviews/:id/turn {message 1–4000}` → `{ reply, proposals }`. 409 if session completed.
  - `POST /interviews/:id/hint` → same as turn with message "Hint please (next rung)."
  - `POST /interviews/:id/finish` → turn with "Wrap up now with the scorecard and cards."
  - `GET /proposals?status=pending`. `POST /proposals/:id/approve` → cards: each `{front, back}` becomes a card (topic = session round/week label, source mock) via revision module; scorecard: validated with `Scorecard` contract, stored on session, session completed. `POST /proposals/:id/reject`. Deciding twice → 409.
- Agent proposal payloads are validated with Zod before storing; invalid ones are dropped (counted in response `dropped`).

## Contracts
`RoundType`, `InterviewCreate`, `MockSession`, `MockMessage`, `InterviewDetail`, `TurnRequest`, `TurnResponse`, `Proposal`, `Scorecard` mirrors `apps/agents/agents_svc/interviewer/scorecard.py`: `criteria` {correctness, problem_solving, communication, depth, hint_handling} each `{score 1–5, evidence 1–500}`, `signal pass|borderline|fail`, `gaps` exactly 3 `{topic, relearn}`, `model_answers` ≤ 20 `{question, outline}`, `flashcards` 3–5 `{front, back}`.

## Web: Practice (under Revise tab, second section, or More)
- Start form: round type select, week number. Chat thread, one question at a time, composer, Hint and Finish buttons.
- Proposal cards inline: "Add 4 cards" Approve / Dismiss; scorecard view with five criteria bars and signal.
- 429 / 503 show a friendly alert; nothing is written without Approve.
