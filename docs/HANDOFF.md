# Handoff: where the build stands

Updated 30 Nov 2026 (session 2). Read this first in every new session (local or cloud), then `CLAUDE.md` and `docs/roadmap.md`.

## State
- Live: https://mypersonalgrowth.vercel.app. Sign-in works (Priyanshu signed in on 30 Nov). The roadmap seeds from the Plan tab.
- Neon prod DB: migrations 0000–0003 applied; **0004–0007 pending** (cards, interviews/agent_runs/proposals, guitar/coach, metrics label + passkey). A new migration needs Priyanshu to run `set -a && . ./.env.local && set +a && npm -w apps/api run db:migrate` locally (auto mode blocks Claude from writing to the live DB).
- Vercel env (Production, Sensitive): `DATABASE_URL`, `CRON_SECRET`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`.
- Local only, gitignored: `.env.local` (Neon), `apps/agents/.env` (`GEMINI_API_KEY`, `INTERNAL_TOKEN`). Cloud sessions don't have them, and don't need them for tests.
- Tests: `npm test` → 3125 green; `cd apps/agents && uv run pytest` → 125 green.
- Pre-commit runs typecheck, lint and `vitest related` on staged files (full suite when contracts, migrations, configs or lockfile change). CI runs the full suite on every push. Don't write RED tests while a commit hook is running (E028).

## Done
| Milestone | Status |
|---|---|
| M0 | ✅ |
| M1 | ✅ (passkeys + metrics UI in 01afef8) |
| M2 | ✅ (iCal signed subscribe URL left) |
| M2.5 | 🟨 large-title collapse, pause-when-scrolled left |
| M3 | ✅ revision (c4d6d9c), mock interviews + proposals + AI caps (4cb0b64); agents hosting left |
| M4 | ✅ guitar exercises, tempo, repertoire, sessions, alphaTab, coach (555e49b) |
| M5–M7 | ⬜ (M5 in progress, specs in `docs/specs/`) |

## Next, in order (goal: finish up to M6)
1. **M5 insights**: spec `docs/specs/m5-insights.md`.
2. **M6**: spec `docs/specs/m6-chat-agents.md` (chat SSE streaming, planner / skill architect / revision coach / insights analyst / career coach, career board, AI usage dashboard).
3. Agents hosting at ₹0 (second Vercel project for `apps/agents` or Render free); until then AI routes return 503 "AI is not configured".
4. M7 later: full review + security audit, PWA offline, push/Telegram/email, backups, Lighthouse.

## How to work (from CLAUDE.md)
- `/feature <name>`: test-writer (RED) → implementer / ui-builder (GREEN) → concept-teacher (learn/ + learn/errors/) → commit + push. Reviewer and security-auditor run only in M7.
- Use worktree agents for independent lanes so failing tests don't block the main pre-commit hook. Merge, run `npm test`, push.
- Rebuild contracts after changing them: `npm -w packages/contracts run build` (api tests read `dist`, see E014/E022).
- ₹0: never upgrade a plan or add a card. No live service calls in tests. Deploy only at milestone ends.
- Replies: start with "Hey Priyanshu,", `⭐ Key:` first, compressed bullets, progress tables, 🙋 You do table for anything needing him. No Claude attribution in commits.

## Known decisions / debt
See `docs/tech-debt.md`. Highlights: scrypt not Argon2id; neon-http has no transactions; ADK not wired (own tool loop); .ics needs a session cookie; Sunday block durations chosen by us (flashcards 20, rebuild 30, mock 30, cheat-sheet 10).
