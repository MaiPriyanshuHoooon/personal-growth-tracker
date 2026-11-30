# M6 Chat, agents, career board, AI usage dashboard

## Chatbot
- Tables: `conversations(id, user_id, title, use_my_data bool default false, created_at, updated_at)`, `chat_messages(id, user_id, conversation_id cascade, role user|model, text, seq identity, created_at)`.
- `POST /chat` → 201 conversation. `GET /chat` list, `GET /chat/:id` → messages. `PATCH /chat/:id {title?, useMyData?}`. `DELETE /chat/:id`.
- `POST /chat/:id/messages {text}` → **SSE stream** (`text/event-stream`): events `delta {text}`, `proposal {…}`, `done {messageId}`, `error {title}`. Server calls agent `chat` (streaming endpoint on agents service `POST /internal/agents/{id}/stream`, NDJSON lines `{type:"delta"|"done", …}`); the TS API re-emits as SSE and stores the full model text at the end. Caps and `agent_runs` as for interviews.
- "Use my data" off by default: when on, the TS API attaches a compact context block (today's tasks, due cards count, streak, forecast) as `<data>`; never other users' rows. No pgvector yet (tech-debt).
- Web: Chat page (More → Chat or a sheet): conversation list, thread, composer, streaming text appears progressively, markdown rendered with `react-markdown` + `rehype-sanitize` (no raw HTML, links `rel="noopener noreferrer"` and `https:` only), "Use my data" toggle.

## Agents (registry entries in apps/agents, all write tools → proposals)
| id | tools | proposal kinds |
|---|---|---|
| `chat` | none | — |
| `planner` | `propose_reschedule` (moves `{taskId, date}`) | `reschedule` |
| `skill_architect` | `propose_track` (`{name, template, metrics[]}`) | `track` |
| `revision_coach` | `propose_cards` | `cards` |
| `insights_analyst` | none (phrases rule-based insights passed as `<data>`) | — |
| `career_coach` | `propose_application` (`{company, role, stage}`) | `application` |
- All reachable via `/coach/:agent` (extend `COACH_AGENTS`). Approving each new proposal kind applies via the owning module's index (tasks move, tracks create, cards create, career create). Prompt-injection golden cases per agent.

## Career board
- Tables: `applications(id, user_id, company 1–80, role 1–80, stage wishlist|applied|screen|interview|offer|rejected, referral 0–120, notes 0–2000, applied_on date?, position int, created_at, updated_at)`.
- `GET/POST /career/applications`, `PATCH /career/applications/:id {stage?, position?, …}`, `DELETE`.
- Web: Kanban (columns per stage), drag between columns (dnd-kit already used by Plan? else keyboard "Move to…" menu), counts per column.

## AI usage dashboard
- `GET /ai/usage?days=30` → `{ today: {requests, tokens, limits}, byDay: [{date, requests, tokens}], byAgent: [{agent, requests, tokens}] }` from `agent_runs`.
- Web: Settings/More card with today's meters vs caps, 30-day bars, per-agent table.
