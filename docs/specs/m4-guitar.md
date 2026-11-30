# M4 Guitar: exercises, tempo logs, repertoire, sessions, tab viewer, coach

## Data (migration 0006, all rows `user_id`-scoped)
- `guitar_exercises(id, user_id, name 1–80, kind rhythm|lead|chords|technique, target_bpm 20–300, created_at)`
- `tempo_logs(id, user_id, exercise_id → cascade, bpm 20–300, clean bool, logged_on date, created_at)`
- `repertoire_items(id, user_id, title 1–120, artist 0–80, status learning|polishing|performance_ready, tab_url? (https only), created_at, updated_at)`
- `practice_sessions(id, user_id, minutes 1–600, note 0–500, logged_on date, created_at)`
- `proposals` gains `agent text not null default 'interviewer'`; `coach_messages` (see Agents).

## Pure domain (`apps/api/src/modules/guitar/domain/progress.ts`)
- `bestCleanBpm(logs)` → highest bpm with `clean = true`, else null.
- `nextTargetBpm(logs, target)` → if the last 3 logs are clean at the same bpm, suggest bpm + 5 (capped at target); if the last log is not clean, suggest the last clean bpm − 5 (min 20); else the last bpm.
- `bpmFlat(logs, today, days = 14)` → true when best clean bpm did not rise within the window (used by M5 insights).

## API (requireUser, cross-user 404, 400 bad input)
- `GET/POST /guitar/exercises`, `DELETE /guitar/exercises/:id`
- `GET /guitar/exercises/:id/tempo` → `{ exercise, logs (newest first), best, suggested }`; `POST /guitar/exercises/:id/tempo {bpm, clean}` → 201 (logged_on = IST today)
- `GET/POST /guitar/repertoire`, `PATCH /guitar/repertoire/:id {status?, title?, artist?, tabUrl?}`, `DELETE`
- `GET /guitar/sessions?from&to`, `POST /guitar/sessions {minutes, note?}` → 201
- Approving a `plan` proposal (kind plan, payload `{ weeks: [{ week 1–4, days: [{ offset 0–27, title, minutes 5–120 }] }] }`) creates tasks on the Guitar track starting tomorrow IST (via tasks module index). Payload validated by `GuitarPlanPayload` in contracts.

## Agents
- Registry entry `guitar_coach`: asks level and goals, then calls `propose_plan` (write tool → proposal kind `plan`). Tools: `propose_plan` only. Prompt-injection golden case like the interviewer's.
- TS: table `coach_messages(id, user_id, agent, role, text, seq identity, created_at)`: one rolling thread per agent, last 30 messages sent as history. `GET /coach/:agent` → `{ messages, proposals (pending, this agent) }`; `POST /coach/:agent/turn {message}` → `TurnResponse`. `:agent` allowlisted (`guitar_coach` now, more in M6). Reuses the interview module's caps, `agent_runs`, proposal mapping (`propose_plan` → kind `plan`).

## Web (Guitar section under More)
- Practice timer "Log session" posts `/guitar/sessions` with the timer's minutes (onComplete) and shows "Logged N min".
- Exercises card: add exercise form, per exercise a tempo log form (BPM, Clean checkbox), best and suggested BPM.
- Repertoire card: add form, status segmented control, delete.
- Tab viewer: `TabViewer` lazy-loads `@coderline/alphatab` only when opened, renders an alphaTex textarea or a file input (.gp/.gp5/.gpx); tests mock the module. Fonts/workers served from `/alphatab/` (copied at build).
- Guitar coach: chat card (same pattern as Practice), plan proposal shows weeks and "Approve plan" / "Dismiss".
