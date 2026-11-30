# Handoff: where the build stands

Updated 30 Nov 2026 (end of session 1). Read this first in every new session (local or cloud), then `CLAUDE.md` and `docs/roadmap.md`.

## State
- Live: https://mypersonalgrowth.vercel.app. Sign-in works (Priyanshu signed in on 30 Nov). The roadmap seeds from the Plan tab.
- Neon prod DB: migrations 0000–0003 applied. A new migration needs Priyanshu to run `set -a && . ./.env.local && set +a && npm -w apps/api run db:migrate` locally (auto mode blocks Claude from writing to the live DB).
- Vercel env (Production, Sensitive): `DATABASE_URL`, `CRON_SECRET`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`.
- Local only, gitignored: `.env.local` (Neon), `apps/agents/.env` (`GEMINI_API_KEY`, `INTERNAL_TOKEN`). Cloud sessions don't have them, and don't need them for tests.
- Tests: `npm test` → 1909 green; `cd apps/agents && uv run pytest` → 96 green.

## Done
| Milestone | Status |
|---|---|
| M0 | ✅ |
| M1 | 🟨 passkeys + metric definitions UI left |
| M2 | ✅ (iCal signed subscribe URL left) |
| M2.5 | 🟨 large-title collapse, pause-when-scrolled left |
| M3 | 🟨 only `apps/agents` (gateway, caps, interviewer state machine, allowlist, scorecard) |
| M4 | 🟨 tuner, metronome, practice timer done (under More) |
| M5–M7 | ⬜ |

## Next, in order (goal: finish up to M6)
1. **M3 revision**: cards + gap list, scheduler 1/3/7/21/45 (+ Sunday snapping, monthly cumulative), Revise tab, review flow; TS API module `revision`.
2. **M3 interviews**: wire TS API ↔ `apps/agents` (internal token, user-scoped tool callbacks), mock session UI (one question at a time, hints, scorecard), gaps → cards as proposals the user approves. Agents hosting: Vercel Python function or similar free option. Live Gemini only with Priyanshu's OK.
3. **M4 rest**: tempo logs, repertoire, exercises, practice timer → session log, alphaTab tab viewer, Guitar coach proposes a 4-week plan.
4. **M1 leftovers**: passkeys (Better Auth passkey plugin, rpID `mypersonalgrowth.vercel.app`), metric definitions UI.
5. **M5 insights**: forecast vs 25 Jul 2027, streaks with rest days + freezes, constellation view, charts, rule-based auto-insights, Sunday report.
6. **M6**: chatbot (streaming, sanitized markdown, "use my data" off by default), Planner / Skill architect / Revision coach / Insights analyst / Career coach, career board, AI usage dashboard.
7. M7 later: full review + security audit, PWA offline, push/Telegram/email, backups, Lighthouse.

## How to work (from CLAUDE.md)
- `/feature <name>`: test-writer (RED) → implementer / ui-builder (GREEN) → concept-teacher (learn/ + learn/errors/) → commit + push. Reviewer and security-auditor run only in M7.
- Use worktree agents for independent lanes so failing tests don't block the main pre-commit hook. Merge, run `npm test`, push.
- Rebuild contracts after changing them: `npm -w packages/contracts run build` (api tests read `dist`, see E014/E022).
- ₹0: never upgrade a plan or add a card. No live service calls in tests. Deploy only at milestone ends.
- Replies: start with "Hey Priyanshu,", `⭐ Key:` first, compressed bullets, progress tables, 🙋 You do table for anything needing him. No Claude attribution in commits.

## Known decisions / debt
See `docs/tech-debt.md`. Highlights: scrypt not Argon2id; neon-http has no transactions; ADK not wired (own tool loop); .ics needs a session cookie; Sunday block durations chosen by us (flashcards 20, rebuild 30, mock 30, cheat-sheet 10).
