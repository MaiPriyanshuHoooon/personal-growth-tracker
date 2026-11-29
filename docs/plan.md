# Plan — Personal Growth OS ("Today is home")

## ⚠️ Hosting change (30 Nov 2026): Vercel + Neon replaces Oracle
Oracle Always Free needs a card for verification, and we have none. New setup, all free and card-free:

| Piece | Before | Now |
|---|---|---|
| Web (Vite PWA) | Caddy on Oracle VM | **Vercel Hobby** static, `<project>.vercel.app` |
| API (Hono) | Node container | **Vercel Function** (Node, Fluid compute) at `/api/*` |
| Database | Postgres in Docker | **Neon Free** Postgres (1 GB, scale-to-zero, pgvector). Dev and tests stay on PGlite |
| Worker / pg-boss | Long-running worker | **None.** Event handlers run inline in the request transaction. **Vercel Cron** (daily): 00:05 IST reschedule, morning nudge, evening streak-at-risk, Sunday report |
| Agents (Python ADK) | Container | Vercel Python Function if the bundle fits, else Hugging Face Spaces (Docker, free). Decided in M3 |
| HTTPS + headers | Caddy | Vercel (automatic TLS) + `vercel.json` headers |
| Domain | DuckDNS | `<project>.vercel.app` (stable, so passkeys bind to it) |
| Backups | pg_dump → Oracle Object Storage | Neon restore history + nightly GitHub Action `pg_dump` encrypted with `age` → workflow artifact |
| Rate limits | In-memory | Postgres-backed (Better Auth DB storage) |

Limits to keep in mind:
- Vercel Hobby is for personal, non-commercial use.
- Function max duration is 300 s, so AI streams must finish within it.
- Neon Free caps storage at 1 GB (plenty for one user). Cold start after 5 min idle is under a second.

Sections below that mention Oracle, Caddy, Docker Compose or DuckDNS are historical.

## Context
- Priyanshu starts a 34-week job-switch roadmap **today (30 Nov 2026)**. He wants one app that shows today's blocks, records what he did, schedules revision, runs mock interviews and coaches him with AI. Guitar is tracked as well.
- Folder `/Users/priyanshu/Desktop/Forensic Tool/Personal Growth Tracker` is **empty**. Not a git repo yet. Mac has Node 26, Python 3.11, uv, git, Java. No Docker.
- **Budget ₹0.** Every service in this plan is free.
- He wants to **learn while I build**: one concept per file in `learn/`, explained with diagrams.
- Section 7 of the brief (the diagrams list) was missing from the paste. I assumed these: C4 context and container, module map, sequence diagrams (tick-off, reschedule, agent tool call) and class diagrams (Scheduler, Agent registry, Gateway).

## Decisions (answers + defaults)
| Topic | Choice |
|---|---|
| Hosting | Oracle Cloud Always Free ARM VM, Docker Compose, Caddy (auto HTTPS), DuckDNS subdomain |
| LLM | Google Gemini free tier only (keys on the server). Adapter seam ready for Groq or Ollama later |
| Stack | **TypeScript everywhere**: React + Vite PWA frontend, Hono (Node 24 LTS) backend, Postgres 17 + pgvector, Drizzle ORM, Zod |
| Agents | **Google ADK in Python** (`google-adk`, run with uv) in a separate internal service `apps/agents` (FastAPI). It is reachable only from the TS API, never from the browser. Its tools call back into the TS API's internal endpoints with a short-lived user-scoped token, so the authz is the same as the UI's |
| Claude models | Main session **Opus = orchestrator**. **Sonnet = coding** (implementer, ui-builder). **Opus = test-writer, reviewer, security-auditor, concept-teacher** |
| Code style | **No comments in code**. Debt notes go to `docs/tech-debt.md`. Tests: **extend an existing table-driven case** (`it.each` / `pytest.mark.parametrize`) before adding a new test |
| Your to-dos | I stop and tell you exactly when something needs you (key, account, login), as a "🙋 You do" table |
| Users | Single user at launch. Every row carries `user_id` |
| Learn notes | `learn/NNN-topic.md` in the repo, with a Mermaid diagram inline and an `.excalidraw` file alongside |
| Guitar | Metronome, timer, BPM logs, **tuner** (Web Audio) and **tab viewer** (alphaTab, open source) |
| Reminders | Web push (iOS and Android), Telegram bot, email (Gmail SMTP) |
| Git | **Public** GitHub repo. Commit after every feature or fix, then push. GitHub Actions CI |

## ⚠️ Conflicts and how I'd balance them
- **"Every element animated" vs performance and a11y.** Animate state changes only (tick, reorder, ring fill, route change), using transform and opacity only. Mesh background is off by default on mobile. `prefers-reduced-motion` and an in-app toggle switch everything to fades.
- **TS backend vs the roadmap's "backend in Python".** The app is TS, so types are shared end to end and there is one language to learn. The FastAPI study project in Phase 2 stays Python and separate.
- **Agents in Python, the rest in TS.** That means two languages, but the Python service is small and isolated, and it matches the ADK you're learning in Google Skills.
- **"Provider-agnostic" with only a Gemini key.** Build the adapter interface plus a Gemini adapter now. Adding Groq later is one file.
- **⚠️ Gemini free tier: Google may use the prompts to improve its products.** So the "use my data" switch ships **off by default**, a warning sits next to it, and nothing secret or personal goes in prompts.
- **iOS push works only after "Add to Home Screen" (iOS 16.4+).** iOS also has no Background Sync, so the offline tick queue flushes when the app opens or comes back online. Telegram is the reliable fallback.
- **Oracle Always Free.** ARM capacity in Mumbai or Hyderabad is sometimes unavailable, and idle VMs can be reclaimed. Mitigation: nightly job and backups keep it active, and an upgrade to Pay-As-You-Go keeps free limits (still ₹0, card on file).
- **Passkeys are bound to the domain.** Pick the DuckDNS name once in M1. Changing it later breaks existing passkeys (password + TOTP remains as fallback).
- **Public repo.** The roadmap seed and the code are public. Secrets live only in GitHub Actions secrets and the server's `.env`. Gitleaks runs in CI.
- **"Missed day never doubles up" when the plan is 100% packed.** Moving work to the next free slot slips the end date. The forecast shows the slip, and the Planner agent proposes compression (Sunday buffer, trimming the bonus episodes).
- **Subagents cannot spawn subagents in Claude Code.** So the "orchestrator" is a slash command run by the main session (`/feature`), not an agent file.

## Step 0 — after approval, before any app code
1. **Global `~/.claude/CLAUDE.md`**: append these rules, keeping the existing two.
   - Explanations: concise, compressed bullets, only what matters.
   - **Bold** the single most important point in each reply, under a `⭐ Key:` line.
   - Explain concepts and architecture with diagrams (Excalidraw file for lasting ones, Mermaid inline for quick ones).
   - Show progress as tables (task | who: main/subagent | status | commit).
   - Commit after every feature and every fix (Conventional Commits, author Priyanshu Malik only), without waiting to be asked. Push when the project says to.
   - If a project has a `learn/` folder, add one file per new concept worth learning that I introduce.
2. **Git history from commit #1**:
   - `git init -b main`.
   - The first commit is the plan docs plus `.gitignore` (`.env*`, `node_modules`, `dist`).
   - `gh repo create personal-growth-tracker --public --source . --push` (checks `gh auth status` first; if you're not logged in, you run `gh auth login`).
   - From then on: one commit + push per feature, fix, doc or learn file. Conventional Commits, author Priyanshu Malik, no Claude attribution.
3. Project dev scaffolding (below), then the first concept files.

## Dev workflow files (Claude Code)
```
CLAUDE.md                       # project rules: modules, TDD loop, commit+push, learn/ rule, test cmds
.claude/settings.json           # hooks: format on edit; Stop hook → npm run typecheck + related tests
.claude/commands/feature.md     # ORCHESTRATOR: plan → test-writer → implementer → reviewer → security → teacher → commit/push
.claude/commands/fix.md         # failing test that reproduces → fix → commit
.claude/commands/learn.md       # write learn/NNN-*.md + .excalidraw for a concept
.claude/agents/test-writer.md      # model: opus   — failing tests first (RED), extends table-driven cases
.claude/agents/implementer.md      # model: sonnet — minimal code to GREEN, no comments
.claude/agents/ui-builder.md       # model: sonnet — UI code with apple-design skill, tokens only
.claude/agents/reviewer.md         # model: opus   — correctness + over-engineering (REFACTOR)
.claude/agents/security-auditor.md # model: opus   — OWASP, authz/IDOR, headers, LLM risks
.claude/agents/concept-teacher.md  # model: opus   — learn/ files + .excalidraw
docs/roadmap.md                    # phase-wise project planner: M0–M7 checklists, status, commit links
lefthook.yml                    # pre-commit: lint, typecheck, unit tests on staged
```
- TDD loop per feature: RED (test-writer) → GREEN (implementer) → REFACTOR (reviewer) → security-auditor on auth, data or AI changes → concept-teacher → commit + push.
- After each feature I report a progress table: step | agent | status | commit.

## `learn/` — first files (the terms you asked about)
`000-index.md` · `001-typescript-for-js-devs` · `002-modular-monolith` · `003-docker-and-compose` · `004-caddy-reverse-proxy-https` · `005-dns-and-duckdns` · `006-oracle-always-free-vm` · `007-llm-gateway-adapter-pattern` · `008-agent-tool-loop` · `009-agent-state-adk-sessions` · `010-tdd-red-green-refactor` · `011-pwa-service-workers-push` · `012-passkeys-webauthn` · `013-spaced-repetition` · `014-events-and-outbox` · `015-design-tokens-theming` · `016-owasp-top10-2025`. One more is added for each new concept during the build.
- File format: what it is (3 bullets), why we use it here, diagram, where it lives in the repo, a gotcha, and a 2-question self-quiz.

## Product spec — MVP vs later
| Module | MVP | Later |
|---|---|---|
| Identity | Passkey + email/password + TOTP, sessions | Multi-user, roles UI |
| Tracks | Templates (Course, Skill, Habit, Project, Reading, Blank), metric types → auto charts, goals, milestones | Track marketplace/share |
| Planning | Phases/weeks/days/tasks with content, Today view, time blocks, drag between days, auto-reschedule, iCal export | Recurrence editor UI |
| Activity | Tick, session log (duration, metrics, note), undo | Voice notes |
| Revision | Cards + gap list, fixed 1/3/7/21/45 + monthly cumulative | FSRS adaptive (`ts-fsrs`) |
| Interview | Mock sessions, rounds, rubric, hint ladder, gaps → cards | Sandboxed code runner |
| Career | Kanban of applications/stages, referrals, offers | Resume tailoring agent |
| Content | Playlists/courses as Resources with per-item progress | URL import (SSRF-guarded) |
| Guitar | Rhythm/Lead sub-tracks, exercises, BPM logs, clean-at-tempo, chord changes/min, repertoire, metronome, timer, tuner, tab viewer | Recordings |
| Insights | Heatmap, rings, plan-vs-actual + forecast, streaks, rule auto-insights, Sunday report | ML insights |
| AI | Chat (streaming, saved, markdown), Interviewer, Planner, Revision coach, Insights analyst, Guitar coach, Skill architect, Career coach | More agents via registry |
| Notifications | Push, Telegram, email: daily nudge, reviews due, streak at risk, Sunday report | Quiet hours UI |
| Settings | Theme/accent/motion/timezone, JSON+CSV export, account delete | — |

Key user stories (each later becomes an acceptance test):
- Open the app → see today's blocks with tick boxes, cards due and what's next.
- Miss Tuesday → Wednesday has no double load; Tuesday's task moves to the next free slot; the forecast updates.
- Tap a heatmap cell → see that day's entries.
- Finish a mock → get a scorecard, 3 gaps, model answers and 3–5 cards with +1/+3/+7/+21/+45 dates.
- Create a "Fingerstyle" track with a BPM metric → charts appear with no code change.

## HLD
- **Modular monolith** (one API process plus one worker process, one DB). Each module is `apps/api/src/modules/<m>/` with `index.ts` as its public service. Cross-module imports go only through `index.ts`, enforced by `eslint-plugin-boundaries` in CI.
```mermaid
flowchart LR
  P[Phone/Desktop PWA<br/>React+Vite] -->|HTTPS JSON, SSE| C[Caddy<br/>TLS, headers, static]
  C --> A[API: Hono<br/>modules + authz]
  A --> DB[(Postgres 17<br/>+pgvector)]
  A --> O[(outbox)] --> W[Worker: pg-boss<br/>projections, cron, reminders]
  A -->|internal HTTP| AG[apps/agents: Python<br/>FastAPI + ADK + gateway] --> GM[Gemini API]
  AG -->|tool calls, user-scoped token| A
  W --> N[Web Push / Telegram / Gmail]
  W --> B[(Backups → Oracle Object Storage)]
```
- **API style**: REST + JSON, Zod schemas in `packages/contracts` shared with the web app (OpenAPI generated via `@hono/zod-openapi`). Cookie sessions. SSE for AI streaming. Cursor pagination. Errors as RFC 9457 problem+json.
- **Events** (transactional outbox → pg-boss handlers → projection tables):

| Event | Producer | Consumers |
|---|---|---|
| `TaskCompleted` / `TaskUncompleted` | Activity | Insights, Streaks, Planning |
| `SessionLogged` | Activity, Guitar | Insights |
| `DayMissed` | Planning (00:05 IST job) | Planning.reschedule, Notifications |
| `PlanRescheduled` | Planning | Insights.forecast |
| `CardReviewed` | Revision | Insights |
| `MockSessionCompleted` | Interview | Revision (cards), Insights (radar) |
| `MilestoneReached` | Tracks | UI celebration, Notifications |
| `TrackCreated` | Tracks | Insights |
| `AgentRunCompleted` | AI | Usage dashboard |

## LLD
**ERD (core; every table has `user_id`, `created_at`, `updated_at`, and all times are UTC)**
- Identity: `users`, `sessions`, `passkeys`, `accounts` (Better Auth schema), `preferences`
- Tracks: `tracks(parent_id, template, name, color)`, `metric_definitions(track_id, key, type, unit, config jsonb)`, `goals`, `milestones`
- Planning: `plans(track_id, start_date, end_date, daily_capacity_min)`, `phases`, `plan_weeks(week_no, topics)`, `tasks(plan_week_id, track_id, planned_date, position, minutes, title, content jsonb, resource_item_id, status, original_date)`, `time_blocks(date, start_local, minutes, task_id)`, `rest_days`
- Activity: `entries(task_id?, track_id, occurred_at, duration_min, note)`, `metric_values(entry_id, metric_definition_id, num, text)`
- Revision: `cards(topic_id, front, back, step, due_on, source)`, `review_logs(card_id, grade, reviewed_at)`, `gap_items`
- Interview: `mock_sessions`, `rounds(type, hints_level)`, `scores(criterion, value, evidence)`, `questions`
- Career: `applications`, `stages`, `contacts`
- Content: `resources`, `resource_items`, `resource_progress`
- Guitar: `exercises(track_id, kind, target_bpm)`, `tempo_logs(bpm, clean bool)`, `repertoire_items(status)`
- AI: `conversations`, `messages`, `agent_runs(agent, tokens_in/out, cost_usd, status)`, `tool_calls(args, result, approved)`, `proposals(status)`
- Ops: `outbox_events`, `audit_log`, `reminders`, projections `daily_activity`, `streak_state`, `forecasts`

**Algorithms** (pure functions in `domain/`, each unit-tested first)
- **Reschedule** (on `DayMissed`, and when the app is opened after a gap):
  - Collect overdue open tasks in order.
  - Walk forward from today and place each into the first non-rest day where `used + minutes ≤ capacity`.
  - Displaced tasks cascade forward the same way, keeping their order.
  - Never exceed capacity, so nothing doubles up. Record `original_date`. Emit `PlanRescheduled`.
- **Spaced repetition**: `Scheduler` interface (`FixedIntervalScheduler` now, FSRS later).
  - Steps `[1,3,7,21,45]`.
  - Pass → next step. Miss → step 0 (1 day).
  - After 45 days the card goes to the monthly cumulative pool (first Sunday: 5 random older topics plus a RAG and agent rebuild).
  - Due dates for steps 3 and 7 snap to the following Sunday review. Steps 21 and 45 are flagged "re-solve from blank".
- **Streak**:
  - A day is `active` (≥1 qualifying activity, threshold configurable, default 30 min, IST day), `rest`, `frozen` or `missed`.
  - The streak counts back from yesterday through active, rest and frozen days.
  - Today is only "at risk" until it ends.
  - Earn 1 freeze per 7 active days, hold at most 2. A freeze is consumed automatically on a missed day.
- **Forecast**:
  - Pace = EWMA of completed planned minutes per available day over 14 days.
  - Remaining minutes ÷ pace = available days needed. Map that onto the calendar (skipping rest days) to get the finish date.
  - Band from p25/p75 daily pace. Compare against 25 Jul 2027 and each checkpoint.
- **Auto-insights**: rule functions over projections, e.g. "behind phase by N days", streak at risk, card recall < 60% on a topic, best 2-hour window, BPM flat for 14 days. Each rule returns `{type, data, severity}`. AI only phrases them.

**Class diagrams** (written as Excalidraw files in `docs/diagrams/`): `Scheduler`, `ModelAdapter`/`AiGateway`, `AgentDefinition`/`AgentRegistry`/`ToolSpec`, the module service interfaces.

## Design system (apple-design skill + frontend-design)
> **Superseded on 30 Nov 2026 by `docs/design.md`:** the Quiet Glass system ported from ForenSight. Our 2 modes × 5 accents keep their own colours; ForenSight supplies the look.
- **Tokens**: one source in `packages/design-tokens/tokens.ts` → build script emits `tokens.css`. Tailwind v4 `@theme` reads the CSS vars, and components read tokens only.
- **Themes**: `<html data-theme="light|dark" data-accent="ember|spruce|crimson|violet|azure">`.
  - Follows `prefers-color-scheme` until you pick.
  - Saved in server `preferences`.
  - A tiny inline script (CSP-hashed) applies the theme before first paint, so there is no flash.
- **Contrast**: a CI test checks every text/background pair for AA. Gradients go on fills only; text on light accents (e.g. Azure) gets dark ink.
- **Type and space**: `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, Inter, sans-serif`. Large titles 34/41. 8 pt grid. Radii 12/16/20. Glass = `backdrop-filter: blur(20px) saturate(180%)` with a solid fallback via `@supports`. Icons: Lucide.
- **Components**: AppShell (bottom TabBar on phones, Sidebar on desktop), LargeTitle, GlassCard, Button (gradient primary/secondary/ghost), Checkbox (animated tick), TaskRow (swipe complete/snooze, drag via dnd-kit), TimeBlock, Ring, Heatmap, LineChart/Radar (Recharts), Sheet, Dialog, Toast-with-Undo, CommandPalette (cmdk), SegmentedControl, Toggle, Skeleton, EmptyState (original SVG), Kanban, Metronome, Tuner, Timer, TabViewer, ChatMessage.
- **Motion** (Motion library + View Transitions API):
  - Springs: `snappy` (stiffness 500, damping 35) for presses and ticks, `gentle` (300/30) for sheets and layout, `bouncy` only for milestone confetti.
  - UI motion ≤ 300 ms. Interruptible. Transform and opacity only.
  - Reduced motion: crossfades only, no confetti, mesh off.

## Security (OWASP Top 10:2025 + LLM Top 10)
| Risk | Controls | Test |
|---|---|---|
| A01 Broken access control (+SSRF) | Deny by default. `requireUser` middleware. Every repo query takes `userId` (no IDOR). CORS allowlist. URL fetch via allowlist, private-IP and redirect block | Authz matrix test: every route × anon/other-user → 401/404. SSRF unit tests |
| A02 Misconfiguration | Caddy headers: CSP (`script-src 'self'` + hash), HSTS, nosniff, `frame-ancestors 'none'`, Referrer-Policy, Permissions-Policy. No prod source maps. Least-privilege DB role. Non-root read-only containers | Header test in CI against a running container |
| A03 Supply chain | npm lockfile, Dependabot, CodeQL, Trivy image scan, Syft SBOM, actions pinned by SHA, cosign keyless signing to GHCR | CI gates |
| A04 Crypto | HTTPS only. Argon2id (`@node-rs/argon2`). `crypto.randomBytes` tokens. Secrets in server `.env` (0600) and GH secrets | Unit test on the hash params |
| A05 Injection / XSS | Drizzle parameterized queries. Zod on every input. Chat markdown via `react-markdown` + `rehype-sanitize` (no raw HTML) | XSS payload tests |
| A06 Insecure design | STRIDE notes per module in `docs/threat-model.md`. Rate limits and AI quotas | Review checklist |
| A07 Auth failures | Better Auth: passkeys, TOTP, HttpOnly/Secure/SameSite=Lax cookies, rotation and expiry, Origin-check CSRF, login rate limit and lockout, generic errors | Auth e2e tests |
| A08 Integrity | Signed images, SRI (no third-party scripts anyway), JSON only | — |
| A09 Logging and alerting | Pino structured logs with redaction. `audit_log` for sign-ins, data changes and tool calls. Grafana Cloud free alerts | Redaction test |
| A10 Exceptional conditions | Central error handler (no stack traces to the client), fail-closed authz, transactions | Error-path tests |
| LLM01/06/05/07/10 | Imported content wrapped as data. Per-agent tool allowlist. Writes become `proposals` needing your approve. Model output rendered sanitized, never executed. No secrets in prompts. Token, request and day caps | Prompt-injection golden cases |

Also: nightly `pg_dump` → Oracle Object Storage (free 20 GB), plus a monthly automated restore test in CI. Export JSON/CSV. Account delete. `docs/security-checklist.md` maps each control → file → test.

## AI plan
- **Gateway** (`apps/agents/gateway`): `ModelAdapter` (Gemini now). Streaming. Logs every call (tokens, est. cost, latency) to `agent_runs`.
  - Hard caps: per-day requests and tokens per user and per agent, kept under Gemini free limits. Cost cap ₹0 means calls are refused, never billed.
- **Agents** = registry entries `{id, systemPrompt, model, tools[], memoryScope, evalSet}`, run by ADK (Python) `LlmAgent` + `Runner`. ADK sessions are stored in Postgres.
  - Tools are thin wrappers that call the TS API's internal endpoints, which use module `index.ts` services with the same `userId` authz as the UI.
  - Write tools never write. They create a `proposal` → you approve in the UI → the service applies it.
- **Interviewer** = ADK agent with a session state machine: `setup → question(n) → probe → hint(0..3) → … → wrapup`.
  - Behaviour follows Appendix B: 2/3 current week + 1/3 from weeks −3/−6, one question at a time.
  - Wrap-up writes the scorecard, gaps and cards through tools.
- **Evals**: `evals/<agent>/*.yaml` golden cases (input → assertions: tool called, no write without proposal, scorecard schema, refuses injection).
  - CI runs them against a recorded-response mock. A nightly workflow runs them live on the free Gemini tier.
- **"Use my data"**: pgvector + Gemini free embeddings, retrieval filtered by `user_id`. Off by default.

## Tech stack and repo
- npm workspaces · Node 24 LTS · TS strict · Vite + React 19 + TanStack Router/Query · Tailwind v4 · Motion · dnd-kit · cmdk · Recharts · alphaTab · `vite-plugin-pwa` (Workbox) + Dexie offline queue · Hono · Drizzle · Postgres 17 + pgvector · pg-boss (jobs, cron) · Better Auth · Python `google-adk` + FastAPI (apps/agents) · `web-push` · Telegram Bot API · Nodemailer (Gmail SMTP) · Pino + OpenTelemetry → Grafana Cloud free.
- **Local, one command**: `npm i && npm run dev`. Uses **PGlite** (real Postgres in WASM), so no Docker needed on the Mac. `npm run seed` loads Appendix A.
```
apps/web/            React PWA (routes/, components/, features/<module>/)
apps/api/            Hono API + worker (src/modules/<m>/{index,routes,service,repo,domain,*.test}.ts)
apps/agents/         Python 3.12 + uv: FastAPI, google-adk, gateway (usage/caps), agent registry, pytest evals
packages/contracts/  Zod DTOs shared web↔api
packages/design-tokens/
evals/               agent golden sets
seed/roadmap.ts      Appendix A (34 weeks, phases, topics, checkpoints, revision rules)
infra/               compose.yml, Caddyfile, backup.sh, deploy.sh
docs/                spec.md, hld.md, lld.md, adr/, threat-model.md, security-checklist.md, diagrams/*.excalidraw
learn/               concept files
.claude/             agents/, commands/, settings.json
```
- **Tests**: Vitest (domain unit tests, API integration on PGlite), Playwright e2e (mobile + desktop viewports) + axe a11y, Lighthouse CI (LCP budget 2.5 s on Moto G-class / 4G throttling), authz matrix, header test.
- **CI/CD** (GitHub Actions, public = free minutes):
  - lint → typecheck → test → build → e2e → Lighthouse → CodeQL/Trivy/gitleaks → build ARM image → sign → push GHCR.
  - On `main`: SSH deploy to the Oracle VM (`docker compose pull && up -d`), then a smoke test.

## Milestones (each one ships and gets committed and pushed)
| M | Scope | Acceptance |
|---|---|---|
| M0 | Repo, CLAUDE.md, agents/commands, lefthook, CI skeleton, tokens, AppShell, first 17 learn files | `npm run dev` runs; CI green; theme + accent switch live |
| M1 | Auth (passkey + password + TOTP), Tracks + templates + metrics, Today view, tick + undo | Sign in on phone; create track; tick a task offline-free path; authz matrix passes |
| M2 | Plan engine, Appendix A seed, reschedule, heatmap, rings, iCal | Today shows Week 1 blocks; missing a day moves tasks without doubling (tests); heatmap drill-down |
| M3 | Revision (cards, gaps, 1/3/7/21/45, monthly), Interview module + Interviewer agent | Mock DSA round end-to-end on Gemini; cards created with correct dates; evals pass |
| M4 | Guitar: sub-tracks, exercises, BPM logs, metronome, timer, tuner, tab viewer; Guitar coach asks level/goals → proposes 4-week plan | Tuner within ±5 cents on a test tone; plan proposal approved creates tasks |
| M5 | Insights: plan-vs-actual + forecast, streaks + freezes, DSA grid, radar, revision health, mock trend, time patterns, Sunday report, auto-insights | Forecast test fixtures; each chart answers its question and drills down |
| M6 | Chatbot + Planner, Skill architect, Revision coach, Insights analyst, Career coach + Career board, usage dashboard | Proposals flow; caps refuse at limit; evals in CI |
| M7 | Hardening: PWA offline + queued sync, push/Telegram/email, Oracle deploy, backups + restore test, headers, Lighthouse, export/delete | LCP < 2.5 s, API p95 < 300 ms, security checklist all ✅ |
- ⚠️ **Fast path**: M1 + the M2 seed come first, so you use the Today view during Week 1. M7 deploy pieces (Oracle VM, DuckDNS) get pulled forward into M1 so you can use it on your phone early.

## Risks
| Risk | Mitigation |
|---|---|
| Scope is huge | Strict milestone order, MVP column only, YAGNI reviewer agent |
| ADK API churn | Gateway seam; agents are plain config; fall back to direct Gemini tool calling |
| Gemini free limits / policy changes | Caps, caching, Groq adapter as a drop-in |
| Oracle capacity / idle reclaim | Retry regions, keep-alive jobs, backups off-box |
| iOS PWA limits | Telegram fallback, flush-on-open queue |
| Your time (2 h/day study) | You only review a progress table + learn files; no setup chores beyond keys/accounts |
| Learning TS while studying | learn/ files tied to real code; types mostly inferred from Zod |

## Verification
- Every feature: tests first, so failing → passing is visible in commits. `npm test`, `npm run e2e`, `npm run lint`, `npm run typecheck` all green before commit.
- Manual: `npm run dev`, open in the in-app browser at mobile viewport, tick a task, reload, check it persists. Theme switch, reduced-motion check.
- Security: authz matrix + header tests in CI; `docs/security-checklist.md` all rows linked to tests.
- Deploy: smoke test hits `/healthz`, sign-in page and headers on the DuckDNS URL.

## Things you'll need to do (free accounts/keys)
- Gemini API key (AI Studio) · GitHub account (repo) · Oracle Cloud signup (when we deploy) · DuckDNS token · Telegram bot via @BotFather · Gmail app password. I never type passwords or keys into sites; you paste them into `.env`.
