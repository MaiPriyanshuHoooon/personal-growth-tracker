# Handoff: where the build stands

Updated 3 Dec 2026 (session 4, cloud, branch `claude/theme-mobile-agent-fixes-p4godn`). Read this first in every new session (local or cloud), then `CLAUDE.md` and `docs/roadmap.md`.

## State
- Session 2 merged into `main` and deployed on 1 Dec 2026 (session 3). Vercel has no git integration: deploy with `npx vercel@latest deploy --prod --yes` from the repo root (CLI is logged in on Priyanshu's laptop).
- Live: https://mypersonalgrowth.vercel.app runs M0–M6. AI routes return 503 until `AGENTS_URL` + `INTERNAL_TOKEN` are set.
- Neon prod DB: migrations 0000–0003 applied; 0004–0009 applied 1 Dec 2026: cards/review logs/gaps, mock sessions/agent_runs/proposals, guitar + coach messages, metric label + passkey, applications + new proposal kinds, conversations + chat messages. Run locally: `set -a && . ./.env.local && set +a && npm -w apps/api run db:migrate` (auto mode blocks Claude from writing to the live DB).
- Vercel env (Production, Sensitive): `DATABASE_URL`, `CRON_SECRET`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`. New optional: `AGENTS_URL`, `INTERNAL_TOKEN` (without them AI routes return 503 "AI is not configured"), `AI_DAILY_REQUESTS` (default 40), `AI_DAILY_TOKENS` (default 200000). Required for sign-up: `ALLOWED_EMAILS` (comma list; unset = nobody can sign up, existing accounts still sign in).
- Local only, gitignored: `.env.local` (Neon), `apps/agents/.env` (`GEMINI_API_KEY`, `INTERNAL_TOKEN`).
- Tests: `npm test` → 3865 green; `cd apps/agents && uv run pytest` → 196 green. All AI calls in tests use fakes.
- Pre-commit: typecheck, lint, `vitest related` on staged files, plus deploy/design-tokens tests when config or styles change. Full suite only in CI. CI runs the full suite on every push. Don't write RED tests while a commit hook runs (E028), and never pipe `git commit` into `tail` (it hides the exit code).

## Session 5 (4 Dec 2026, laptop) — UI polish, deployed 4 Dec (CLI, `2be8dab`): healthz 200, /api/chat + /api/proposals 401, /, /chat, sw.js 200
- Laptop layout: hidden kept-mounted chat page made `.main` a flex column and squeezed every page (E045, `8b6b5e0`).
- Chat: glowing thinking orb with step labels until the reply starts; approving a proposal shows "Applying…", then opens the changed page (roadmap → Customize) with a "Done by the assistant" banner and fresh data (`b9f3056`).
- Shimmering skeletons on Plan, Customize, Topics, Review, Career, chat threads (`ad8fea8`).
- Readability on every scene: `--veil` (72% canvas + blur) under cards/pills/fields/career columns, text halo, heavier sakura scrim, opaque Bubble pop and chat bubbles (E046, `6e6ff1d`).
- Priyanshu's live roadmap already starts Mon 7 Dec (the assistant's set_start_date was applied).
- Open ask: 30 min public speaking every day on the live roadmap — no bulk "repeat daily" in Customize yet.

## Session 4 (3 Dec 2026, cloud + laptop) — M10 + UI round, Neon 0012 applied, deployed
- Branch `claude/theme-mobile-agent-fixes-p4godn`. Tests: web 1646, API 1694, agents 215, all green.
- Scenes: phones animate (gate `phone` setting), reduced density 0.75, 0.9× canvas under 768 px, 2D fallback with sun/sunset, leaves, petals, aurora ribbons (E038). New **Cherry blossom** scene (`worlds/sakura.ts`): gusty horizontal wind, streaks, tumbling petals. Inline theme script changed → CSP hash in `vercel.json` updated.
- Windows select options readable (E039). Phone layout: track rows, roadmap pager, chat composer (E040).
- Assistant agent (learn 077): chat agent has `propose_roadmap_changes`, `propose_reschedule`, `propose_track`, `propose_cards`, `propose_application`. API stores them as pending proposals linked to the conversation (`proposals.source_conversation_id`, kind `roadmap`), chat shows Approve/Dismiss cards, approve applies via `planning.applyRoadmapOps`. New chats start with "Use my data" on so the agent can see the roadmap.
- Free: Gemini free tier through the existing agents service; ADK not added (see learn 077).
- 3 Dec, laptop: fast-forwarded into `main` (`89f055e`), Neon `0012_assistant_roadmap_proposals` applied and checked (`proposals.source_conversation_id` uuid nullable, `proposal_kind` has `roadmap`, 13 migrations).
- 3 Dec, laptop, UI round (all browser-checked with a local mock API):
  - Scenes animate at reduced density on data saver, battery saver and low memory; still only for reduced motion or motion off.
  - Chat: "…" menu with Rename and Delete (glass alertdialog), rounder and more transparent bubbles, "Use my data" moved into the footer, HTTP 5xx phrases become "Couldn't reach the assistant".
  - Errors in chat and the guitar coach offer Try again plus a **Bubble pop** mini-game (pure rules in `game/bubbleRules.ts`, learn 078). It fills the chat message area in liquid glass; in the coach card it is full screen.
  - Sidebar: clicking a module opens its drop-down and moves the highlight; only a sub-module opens a page. Chat still opens straight away.
  - Today drops the "Marked done / Undo" toast; Settings drops the old New track card.
  - Sakura scene is a real photo (Unsplash, Redd Francisco) sampled in the shader with the canopy swaying in the wind and petals on top (learn 079). The 2D fallback still draws the old tree (tech-debt).
  - Errors E041–E043.
- Review + audit of `1c368e7..HEAD` before deploy: fixed add_week into an earlier phase (`791d4f6`), failed chat turns store nothing and replies keep ≤3 proposals (`b9fbe37`), sidebar highlight on plain pages (`461fd52`). Deferred items are in `docs/tech-debt.md`.
- **Deployed 3 Dec 2026** (CLI, `4f5ba4d`): healthz 200; /api/tracks, /api/chat and /api/proposals 401; /, /chat and sw.js 200; CSP hash matches; sakura photo asset 200 (379 KB webp).
- Decided 3 Dec: new chats keep "Use my data" on by default (Priyanshu); the switch in the chat footer turns it off per chat.
- Live Gemini smoke only with Priyanshu's OK.

## Session 3 (1 Dec 2026, laptop) — in progress
- Done + deployed: Neon 0004–0009 applied, session 2 merged to `main` and deployed (CLI), `pgt-agents` Vercel project live (root `apps/agents`, git-connected, auto-deploys from `main`), sign-up allowlist (`ALLOWED_EMAILS`), Pool driver (transactions work), Gemini default `gemini-3.5-flash`, low thinking + 50 s agents timeout. Live Gemini smoke passed (3 calls).
- UI overhaul specs: `docs/specs/m7-room-themes.md`, `docs/specs/m7-ui-overhaul.md` (Lane A data/topics, Lane B themes, Lane C new IA option A: Today · Learn · Progress · Studio + ⌘K command bar + profile sheet).
- Lane B (themes) GREEN, Lane A web GREEN, Lane A API being implemented. Not yet committed at time of writing — check `git status` / `git log`.
- Done 1 Dec: lane B themes (`f9c7bdf`), lane A topics + `GET /tasks` + roadmap weeks + GET cache (`0d2f12f`), Neon 0010 applied, resources per task and roadmap week from `RESOURCES`/`resourceForTask`/`resourcesForPhase` in contracts (`daffb1c`). All pushed.
- Done 1 Dec: Lane C1–C3 (`0456d38`, `32ef393`, `a251c32`), learn 065–070, deployed to prod (CLI) and curl-checked (healthz 200, /api/tracks and /api/tasks 401, /learn/topics and /studio 200, assets immutable cache).
- Next: M7 hardening — full review + security audit and fixes test-first, PWA offline + queued ticks, reminders, backups, Lighthouse budget (CLS/LCP on live). Small UI leftovers: Studio tile live stats, close open Studio tool on page hide (tech-debt), sidebar Proposals (n)/Career shortcuts, sheet drag-to-dismiss, charts before Topics on Progress.
- Progress tables must include a % column and an overall %.

## Session 3, M8 (2 Dec 2026, evening)
- Deployed: module sidebar (Today, Roadmap, Learn, Studio, AI Agents, Progress, Career, Settings), right-side chat panel (⌘K), Appearance popover, Settings list page, scenes trimmed to calm/autumn/spring/ocean/aurora, readable roadmap, Progress graphics, heatmap ring and month labels, roadmap editor (API `1b08c1d`, web `8b551d5`, which went in under the "docs" message by mistake).
- Tests: DB migrated once and cloned per test, every test DB closed (`2c9b779`, E037). Peak worker memory dropped from 12 GB to under 1 GB. Pre-commit runs related tests only; CI builds contracts first and is green again (`b154973`). Check `gh run list` after every push.
- Live check: new routes return 401 when signed out (the first minute after the alias switch returned 404 from the old deployment), and the CSP hash matches.

## Session 3 continued (2 Dec 2026)
- Done + deployed 2 Dec: review + audit fixes (`ebf9f59`, `45fceaf`, Neon 0011 applied), PWA offline + tick queue (`b93ffb7`), local dev PGlite + `apps/api/.env.development.local` (`999e150`), export + account delete (`c12cee7`), exact ForenSight rooms + WebGL living worlds + eye button + data card (`a7e2f79`). Live curl-check: healthz 200, /api/export and DELETE /api/account 401, sw.js + manifest 200, CSP hash matches.
- Dropped by Priyanshu: reminders (push/Telegram/email) and backups.
- Local dev: `npm run dev` uses a persisted PGlite in `apps/api/.data/pglite` when `DATABASE_URL` is unset; the local account is separate from live.
- Lighthouse done (mobile LCP 2.4 s, tight against the 2.5 s budget: watch entry chunk size). Next: small UI leftovers below.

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
| M7 | ✅ Lighthouse mobile 93 / LCP 2.4 s / CLS 0 |

## Next, in order
1. **Go live with session 2** (needs Priyanshu, see "Laptop steps" below): migrate Neon, host agents, deploy.
2. **Live Gemini smoke test** (only with Priyanshu's OK): one Practice mock, one Guitar coach plan, one chat message. Check `agent_runs` and caps.
3. **M7**: full review (reviewer) + security audit (security-auditor) over the whole codebase, then fixes test-first; transactions (neon-serverless Pool) for approvals, seeding, career moves; PWA offline + queued ticks; push/Telegram/email reminders; backups; Lighthouse budget.
4. Small leftovers: M2.5 title collapse + scroll pause, iCal signed URL, DSA grid + guitar BPM chart, `.sr-only` global rule, duplicate guitar coach card, conversation rename/delete UI. See `docs/tech-debt.md`.

## Laptop steps (Priyanshu)
```bash
git fetch origin
git switch claude/theme-mobile-agent-fixes-p4godn
git pull
npm ci
npm -w packages/contracts run build
npm run typecheck && npm test
(cd apps/agents && uv sync && uv run pytest)
set -a && . ./.env.local && set +a && npm -w apps/api run db:migrate
```
Then merge into `main` (PR or `git switch main && git merge --ff-only claude/theme-mobile-agent-fixes-p4godn && git push`), and deploy.

## How to work (from CLAUDE.md)
- `/feature <name>`: test-writer (RED) → implementer / ui-builder (GREEN) → concept-teacher (learn/ + learn/errors/) → commit + push. Reviewer and security-auditor run only in M7.
- Run implementer and ui-builder in parallel on disjoint files; the orchestrator fixes provably wrong tests (E025, E031, E033).
- Rebuild contracts after changing them: `npm -w packages/contracts run build` (api tests read `dist`, see E014/E022/E026).
- ₹0: never upgrade a plan or add a card. No live service calls in tests. Deploy only at milestone ends.
- Replies: start with "Hey Priyanshu,", `⭐ Key:` first, compressed bullets, progress tables, 🙋 You do table for anything needing him. No Claude attribution in commits.

## Known decisions / debt
See `docs/tech-debt.md`. Highlights: scrypt not Argon2id; neon-http has no transactions (approvals, seeding, career moves are not atomic); ADK not wired (own tool loop); agents `/stream` chunks the finished reply; .ics needs a session cookie; Sunday block durations chosen by us.
