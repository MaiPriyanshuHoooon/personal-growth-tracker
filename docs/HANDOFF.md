# Handoff: where the build stands

Updated 30 Nov 2026 (end of session 2, cloud). Read this first in every new session (local or cloud), then `CLAUDE.md` and `docs/roadmap.md`.

## State
- Session 2 merged into `main` and deployed on 1 Dec 2026 (session 3). Vercel has no git integration: deploy with `npx vercel@latest deploy --prod --yes` from the repo root (CLI is logged in on Priyanshu's laptop).
- Live: https://mypersonalgrowth.vercel.app runs M0–M6. AI routes return 503 until `AGENTS_URL` + `INTERNAL_TOKEN` are set.
- Neon prod DB: migrations 0000–0003 applied; 0004–0009 applied 1 Dec 2026: cards/review logs/gaps, mock sessions/agent_runs/proposals, guitar + coach messages, metric label + passkey, applications + new proposal kinds, conversations + chat messages. Run locally: `set -a && . ./.env.local && set +a && npm -w apps/api run db:migrate` (auto mode blocks Claude from writing to the live DB).
- Vercel env (Production, Sensitive): `DATABASE_URL`, `CRON_SECRET`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`. New optional: `AGENTS_URL`, `INTERNAL_TOKEN` (without them AI routes return 503 "AI is not configured"), `AI_DAILY_REQUESTS` (default 40), `AI_DAILY_TOKENS` (default 200000). Required for sign-up: `ALLOWED_EMAILS` (comma list; unset = nobody can sign up, existing accounts still sign in).
- Local only, gitignored: `.env.local` (Neon), `apps/agents/.env` (`GEMINI_API_KEY`, `INTERNAL_TOKEN`).
- Tests: `npm test` → 3865 green; `cd apps/agents && uv run pytest` → 196 green. All AI calls in tests use fakes.
- Pre-commit: typecheck, lint, `vitest related` on staged files (full suite when contracts, migrations, configs or lockfile change). CI runs the full suite on every push. Don't write RED tests while a commit hook runs (E028), and never pipe `git commit` into `tail` (it hides the exit code).

## Session 3 (1 Dec 2026, laptop) — in progress
- Done + deployed: Neon 0004–0009 applied, session 2 merged to `main` and deployed (CLI), `pgt-agents` Vercel project live (root `apps/agents`, git-connected, auto-deploys from `main`), sign-up allowlist (`ALLOWED_EMAILS`), Pool driver (transactions work), Gemini default `gemini-3.5-flash`, low thinking + 50 s agents timeout. Live Gemini smoke passed (3 calls).
- UI overhaul specs: `docs/specs/m7-room-themes.md`, `docs/specs/m7-ui-overhaul.md` (Lane A data/topics, Lane B themes, Lane C new IA option A: Today · Learn · Progress · Studio + ⌘K command bar + profile sheet).
- Lane B (themes) GREEN, Lane A web GREEN, Lane A API being implemented. Not yet committed at time of writing — check `git status` / `git log`.
- Next: commit lanes A + B (separate commits), run migration 0010 (`detail` column; Priyanshu approved running migrations), add resources per block (see below), Lane C RED → GREEN with a commit per piece, then deploy with `npx vercel@latest deploy --prod --yes` (Priyanshu approved deploying directly, no screenshot round) and curl-check `/api/healthz`, 401 on `/api/tracks`, 403 stranger sign-up.
- Resources per block (from docs/appendix.md): AI course → Padho with Pratyush AI Engineer (episodes per week topics); Google Skills → Develop Agents with ADK (badge lab); DSA → Padho with Pratyush DSA Patterns 2025; Backend / Backend project → roadmap.sh backend (https://roadmap.sh/backend); System design → System Design Primer (https://github.com/donnemartin/system-design-primer). Expose as `Task.resource` (computed from title on read, no migration) and a `resources` list on `GET /plan`; show on tasks, week board and roadmap weeks.
- Progress tables must include a % column and an overall %.

## Done
| Milestone | Status |
|---|---|
| M0 | ✅ |
| M1 | ✅ passkeys + metric definitions UI (01afef8) |
| M2 | ✅ (iCal signed subscribe URL left) |
| M2.5 | 🟨 large-title collapse, pause-when-scrolled left |
| M3 | ✅ revision (c4d6d9c), mock interviews + proposals + AI caps (4cb0b64) |
| M4 | ✅ guitar (555e49b) |
| M5 | ✅ insights (2353459) |
| M6 | ✅ agents + career + AI usage (14d403a), streaming chat (ff04911) |
| M7 | ⬜ |

## Next, in order
1. **Go live with session 2** (needs Priyanshu, see "Laptop steps" below): migrate Neon, host agents, deploy.
2. **Live Gemini smoke test** (only with Priyanshu's OK): one Practice mock, one Guitar coach plan, one chat message. Check `agent_runs` and caps.
3. **M7**: full review (reviewer) + security audit (security-auditor) over the whole codebase, then fixes test-first; transactions (neon-serverless Pool) for approvals, seeding, career moves; PWA offline + queued ticks; push/Telegram/email reminders; backups; Lighthouse budget.
4. Small leftovers: M2.5 title collapse + scroll pause, iCal signed URL, DSA grid + guitar BPM chart, `.sr-only` global rule, duplicate guitar coach card, conversation rename/delete UI. See `docs/tech-debt.md`.

## Laptop steps (Priyanshu)
```bash
git fetch origin
git switch claude/optimistic-brahmagupta-n9gl6z
git pull
npm ci
npm -w packages/contracts run build
npm run typecheck && npm test
(cd apps/agents && uv sync && uv run pytest)
set -a && . ./.env.local && set +a && npm -w apps/api run db:migrate
```
Then merge into `main` (PR or `git switch main && git merge --ff-only claude/optimistic-brahmagupta-n9gl6z && git push`), and deploy.

## How to work (from CLAUDE.md)
- `/feature <name>`: test-writer (RED) → implementer / ui-builder (GREEN) → concept-teacher (learn/ + learn/errors/) → commit + push. Reviewer and security-auditor run only in M7.
- Run implementer and ui-builder in parallel on disjoint files; the orchestrator fixes provably wrong tests (E025, E031, E033).
- Rebuild contracts after changing them: `npm -w packages/contracts run build` (api tests read `dist`, see E014/E022/E026).
- ₹0: never upgrade a plan or add a card. No live service calls in tests. Deploy only at milestone ends.
- Replies: start with "Hey Priyanshu,", `⭐ Key:` first, compressed bullets, progress tables, 🙋 You do table for anything needing him. No Claude attribution in commits.

## Known decisions / debt
See `docs/tech-debt.md`. Highlights: scrypt not Argon2id; neon-http has no transactions (approvals, seeding, career moves are not atomic); ADK not wired (own tool loop); agents `/stream` chunks the finished reply; .ics needs a session cookie; Sunday block durations chosen by us.
