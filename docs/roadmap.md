# Roadmap — phase-wise build planner

Legend: ⬜ todo · 🟨 in progress · ✅ done. Each ✅ links its commit.

| M | Goal | Status |
|---|---|---|
| M0 | Foundation: repo, workflow, tokens, app shell, learn files | ✅ |
| M1 | Sign-in, tracks, Today view, tick + undo, early deploy | ✅ |
| M2 | Plans seeded from roadmap, reschedule, heatmap, rings, iCal | ✅ (iCal subscribe URL left) |
| M2.5 | Scenes: scene engine, Seasons, Cosmos, Aurora, Ocean, signature animations | 🟨 (title collapse, scroll pause left) |
| M3 | Revision + interview practice + Interviewer agent | 🟨 (agents service only) |
| M4 | Guitar: metrics, metronome, timer, tuner, tab viewer, coach | ✅ (agents hosting pending) |
| M5 | Insights: forecast, streaks, charts, auto-insights, Sunday report | ✅ |
| M6 | Chatbot + remaining agents + career board + usage dashboard | ✅ (live Gemini evals + hosting pending) |
| M7 | Hardening: offline sync, security, performance | ✅ |
| M8 | Modules, chat panel, readable roadmap, roadmap editor | ✅ |

## M0 — Foundation
- ✅ Public GitHub repo, plan in `docs/plan.md`
- ✅ Project CLAUDE.md, subagents, `/feature` `/fix` `/learn`
- ✅ Docs: plan (spec/HLD/LLD), design system (`docs/design.md`)
- ✅ learn/ 000–020
- ✅ npm workspaces: web, api, contracts, design-tokens
- ✅ Quiet Glass tokens → CSS; mode + accent switch live; Liquid Glass controls
- ✅ App shell: floating tab bar (phone), inset sidebar (desktop), large titles
- ✅ API `/healthz` + problem+json errors + security headers (PGlite moves to M1)
- ✅ CI: typecheck, lint, test, build, gitleaks
- ✅ Pre-commit hook (typecheck, lint, `vitest related` on staged sources; full suite when contracts, migrations, configs or lockfile change); CI runs the full suite on every push
- Acceptance: `npm run dev` runs; CI green; theme switch works

## M1 — Sign-in, tracks, Today
- ✅ Better Auth: email + password (scrypt, Argon2id in tech-debt) + TOTP + DB rate limit + passkeys (`@better-auth/passkey`, rpID from `BETTER_AUTH_URL`)
- ✅ Authz middleware (requireUser) + authz matrix test
- ✅ Tracks CRUD + templates + metric definitions: API; UI list, create, edit, delete; metric definitions UI (`/tracks/:id/metrics`)
- ✅ Today view: time blocks, tick boxes, optimistic tick + undo, quick add (API + UI)
- ✅ Deploy: Vercel (web + Hono function, mypersonalgrowth.vercel.app) + Neon Postgres + security headers in vercel.json
- Acceptance: sign in on phone ✅ (30 Nov, Priyanshu), create a track, tick a task; cross-user requests 404 ✅

## M2 — Plans and heatmap
- ✅ Plan/phase/week/task model, seed from Appendix A (34 weeks): API + Plan page (seed button, phases, checkpoints, week view)
- ✅ Reschedule algorithm (never doubles up) + tests (`POST /plan/reschedule`)
- ✅ Drag tasks between days + keyboard Move menu (`PATCH /tasks/:id/move`, 409 Day is full); Catch up missed days
- ✅ Contribution heatmap + drill-down (`GET /activity`); activity rings on Today
- 🟨 iCal export (`GET /plan/calendar.ics`); ⬜ signed subscribe URL
- Acceptance: Today shows Week 1; a missed day moves forward without overload

## M2.5 — Scenes and delight
- ✅ Scene engine: lazy canvas layer, pause when hidden, capability and motion gating, static fallback; ⬜ pause when scrolled away
- ✅ Seasons (IST date → Winter / Spring / Summer / Monsoon / Autumn), Cosmos, Aurora, Ocean (canvas 2D; WebGL not used)
- ✅ Tick burst / shooting star, streak flame, milestone confetti / supernova
- 🟨 View Transitions between tabs ✅; ⬜ large title collapse on scroll
- ✅ Settings: Mode, Accent, Scene, Motion
- Acceptance: 60 fps on a mid-range Android in the Chrome performance panel; LCP unchanged; reduced motion shows static scenes

## M3 — Revision and interviews
- ✅ Cards, gap list, scheduler 1/3/7/21/45 (Sunday snapping, re-solve flag), monthly cumulative (seeded pick of 5), Revise tab review flow (`/cards`, `/gaps`, `/revision/due`)
- 🟨 apps/agents: FastAPI + ADK + gateway (caps, usage log): ✅ FastAPI internal service (`POST /internal/agents/{id}/turn` behind `INTERNAL_TOKEN`, `GET /healthz`); ✅ gateway (`ModelAdapter`, `FakeAdapter`, `GeminiAdapter`, per-user daily request + token caps → `CapExceeded`/429, usage record per call via injected sink); ✅ own minimal tool loop with per-agent allowlist, write tools → proposals, user/tool content wrapped as `<data>`, prompt-injection golden cases; ⬜ ADK `LlmAgent`/`Runner` wiring; ✅ stateless turns (history per request, usage per turn); ⬜ Postgres usage sink (`agent_runs`) and sessions; ✅ CI job; ✅ TS API ↔ agents wiring; ⬜ hosting
- 🟨 Interviewer agent (Appendix B) + evals: ✅ registry entry + prompt; ✅ pure session state machine (setup → question(n) → probe → hint(0..3) → wrapup); ✅ 2/3 current week + 1/3 weeks −3/−6 topic picker over weeks 1–34; ✅ scorecard pydantic schema, retry once then error; ⬜ state machine wired into turns; ⬜ `evals/` YAML golden cases + nightly live run
- ✅ Mock sessions (Practice under Revise: start, turn, hint, finish), scorecard, cards via proposals the user approves; daily AI caps in `agent_runs`; TS ↔ agents HTTP client (`x-internal-token`, 10 s timeout); ⬜ agents hosting
- Acceptance: a DSA mock end-to-end creates cards with the right dates

## M4 — Guitar
- ✅ Rhythm/Lead sub-tracks, exercises, tempo logs (best clean + suggested BPM), repertoire
- 🟨 ✅ Metronome, practice timer, tuner (YIN, ±5 cents tested); ✅ tab viewer (alphaTab, lazy-loaded, alphaTex + Guitar Pro files); ✅ practice timer → session log
- ✅ Guitar coach: asks level/goals, proposes a 4-week plan; approve → tasks on the Guitar track
- Acceptance: tuner within ±5 cents; approving the proposal creates tasks

## M5 — Insights
- ✅ Forecast vs 25 Jul 2027 (EWMA pace, p25/p75 band), plan vs actual
- ✅ Streaks with rest days and freezes (`/rest-days`)
- ✅ Constellation view (mastered topics as stars)
- ✅ Skill radar, revision health, mock trend, time patterns, plan vs actual (Recharts, lazy chunk, Show data tables); ⬜ DSA grid, guitar BPM chart
- ✅ Rule-based auto-insights; Sunday weekly report (`/insights/*`)
- Acceptance: each chart answers its question and drills down

## M6 — Chat and agents
- ✅ Chatbot (SSE relay of agents NDJSON stream, saved conversations, react-markdown + rehype-sanitize, https-only links, "use my data" off by default)
- ✅ Planner, Skill architect, Revision coach, Insights analyst, Career coach (registry + allowlists + proposal kinds reschedule/track/cards/application; Agents page under More)
- ✅ Career board (stages, keyboard Move menu); AI usage dashboard (`/ai/usage`)
- Acceptance: proposals flow; caps refuse at limit; evals in CI

## M7 — Hardening
- ✅ Room themes (Spruce, Ember, Violet, Crimson, Graphite, Case File) — `f9c7bdf`
- ✅ Topics and resources on every task, `GET /tasks`, roadmap weeks, GET cache — `0d2f12f`, `daffb1c`
- ✅ UI overhaul: 4 destinations + URLs, ⌘K command bar (Ask AI, Proposals, Jump to, Quick add), profile sheet, Today home, Topics path, Studio tiles, Progress bento, skeletons, entry chunk 24 kB gzip — `0456d38`, `32ef393`, `a251c32`; deployed 1 Dec 2026
- ✅ Full-codebase review (reviewer) and security audit (security-auditor), fixes test-first — `ebf9f59`, `45fceaf`
- ✅ PWA offline reads + queued ticks, installable — `b93ffb7`
- ➖ Reminders dropped by Priyanshu (2 Dec 2026): no push, Telegram or email
- ➖ Backups dropped by Priyanshu (2 Dec 2026); Neon's built-in restore window is the only safety net
- ✅ Export my data + account delete (type email to confirm) — `c12cee7`, `a7e2f79`
- ✅ Exact ForenSight rooms, WebGL living worlds (winter, autumn, spring, monsoon, ocean, aurora, cosmos) with working Reduced mode, password eye button — `a7e2f79`; local dev on persisted PGlite — `999e150`; deployed 2 Dec 2026
- ✅ Security headers test; Lighthouse on live 2 Dec 2026: mobile Perf 93 · A11y 100 · BP 96, LCP 2.4 s, CLS 0, TBT 10 ms; desktop Perf 100, LCP 0.4 s; meta description added; ➖ signed images (no user images)
- Acceptance: LCP < 2.5 s, API p95 < 300 ms, checklist all ✅

## M8 — Modules, chat panel, roadmap editor (spec `docs/specs/m8-modules-chat-panel-roadmap-editor.md`)
- ✅ Sidebar of 8 modules with sub-items (Today, Roadmap, Learn, Studio, AI Agents, Progress, Career, Settings); no glow, translucent; "Personal Growth Tracker"; no black flash (view transitions removed)
- ✅ Chat in a resizable right panel (⌘K) with history; Appearance popover stays open; Settings list page; scenes trimmed to calm, autumn, spring, ocean, aurora
- ✅ Readable roadmap (phase sections, full-width weeks, bullet topics), Progress graphics (forecast chart, streak ring + 30-day strip), heatmap white ring + month labels
- ✅ Roadmap editor: starter or blank template, plan details, phases, weeks, tasks, start over (API + Customize page)

## M9 — Feedback round (3 Dec 2026)
- ✅ Instant reload: signed-in hint, persisted reads with background refresh, idle preload of page chunks
- ✅ Mobile perf: WebGL scene still on phones, no SVG refraction under 768 px (re-measure Lighthouse on live)
- ✅ Sidebar: clicking a module only opens its sub-modules (phones still navigate)
- ✅ Chat is its own module (history in the sidebar, composer pinned, icon send); right panel and per-agent pages removed; `/agents/*` redirects to `/chat`
- ✅ Appearance: accent follows the theme (Graphite → white, Case File → graphite, rooms → own colour); accent picker and Spring scene removed
- ✅ Roadmap Plan: one card, one week per page (First/Previous/Next/Last), day headings + task bullets
- ✅ Customize: add/delete phase (409 while it has weeks), paged weeks with 7 labelled days and one-row add per day
- ✅ Learn: gaps removed from Review; Topics is a two-column strike-through checklist (localStorage)
- ✅ Studio: Tuner · Practice (timer + metronome, keep running in background) · Tabs; Exercises and Repertoire removed
- ✅ Progress split into Overview · Activity · Charts
- ✅ Deploy (2026-12-03, smoke checks green)
- ⬜ Live Lighthouse mobile check (Priyanshu)

## M10 — Themes, phones, assistant agent (3 Dec 2026)
- ✅ Scenes animate on phones (lighter "phone" setting); reduced density keeps leaves; sharper canvas under 768 px
- ✅ 2D fallback (no WebGL) draws sun/sunset, real leaves, petals, brighter aurora ribbons
- ✅ Cherry blossom scene: gusty horizontal wind, wind streaks, tumbling petals, tree canopy
- ✅ Select options readable on Windows (opaque option colours)
- ✅ Phone layout: track rows, roadmap pager, chat composer above the tab bar
- ✅ Chat assistant acts: roadmap edits, reschedule, trackers, cards, applications as in-chat proposals with Approve (Neon 0012 needed)
- ✅ UI round: chat rename/delete menu, Bubble pop on errors, sidebar drop-downs, sakura photo scene with wind
- ✅ Review + audit: add_week only into the last phase, failed turns store nothing, ≤3 proposals per reply, sidebar highlight
- ✅ Neon migration 0012 applied, deployed 3 Dec 2026
