# learn/ index

One concept per file. Each has a key line, a diagram, a gotcha and a 2-question quiz.

Errors we hit and how we fixed them: [learn/errors index](errors/000-index.md).

```mermaid
flowchart LR
  TS[001 TypeScript] --> MM[002 Modular monolith] --> EV[014 Events + outbox]
  MM --> TDD[010 TDD]
  DK[003 Docker] --> CD[004 Caddy] --> DNS[005 DNS] --> VM[006 Oracle VM]
  GW[007 LLM gateway] --> LOOP[008 Tool loop] --> ST[009 Agent state]
  PWA[011 PWA] --> PK[012 Passkeys]
  SR[013 Spaced repetition]
  DT[015 Design tokens] --> GM[017 Glass materials] --> LG[018 Liquid Glass]
  SP[019 Springs + perf] --> LG
  SP --> CV[020 Canvas loop]
  SEC[016 OWASP] -.covers.-> MM & CD & LOOP & PK
  SF[021 Vercel functions] --> ENV[022 Env + secrets] --> NEON[023 Neon Postgres]
  SF -.replaces.-> VM
  NEON --> DZ[024 Drizzle + migrations] --> PGL[025 PGlite tests]
  DZ --> TI[027 Tenant isolation]
  SF --> EXP[026 exports conditions]
  SEC -.covers.-> TI
  SC[028 Session cookies] --> TI
  SC --> TOTP[029 TOTP 2FA]
  SC --> AG[030 AuthGate]
  PK -.later.-> SC
  AG --> OPT[031 Optimistic UI + undo]
  NEON -.cold start.-> OPT
  CV --> PE[032 Capability gating]
  OPT --> TZ[033 IST date from UTC]
  TZ --> CV
  TZ --> RS[034 Reschedule]
  DZ --> SEED[035 Idempotent seed]
  RS --> BU[036 Batched UPDATE]
  TI -.scopes.-> BU
  SR --> FIS[040 Fixed-interval scheduler] --> SDS[041 Seeded shuffle]
  SF --> SL[042 Stateless services]
  ST -.replaced by.-> SL
  PR37[037 Tool allowlist + proposals] --> PAR[043 Proposals approve/reject]
  SL --> CAP[044 Daily caps in DB]
  TZ --> CAP
  SL --> ISS[045 Internal service calls]
  ISS -.429.-> CAP
  SL --> SEQ[046 Ordering ties: seq]
  TDD --> PO[047 Progressive overload]
  TZ --> PO
  PE --> LZ[048 Lazy-load alphaTab]
  SEC -.CSP unchanged.-> LZ
  PR37 --> REG[049 Agent registry + plan → tasks]
  PAR --> REG
  TI -.scopes.-> REG
  PK --> PKB[050 Passkeys + Better Auth]
  SC --> PKB
  DZ --> BF[051 Safe backfill migration]
  BF --> SLUG[052 Slugs as keys]
  PAR -.0 rows → 409.-> SLUG
  MM --> COR[055 Compute-on-read]
  EV -.later.-> COR
  COR --> FC[053 EWMA forecast]
  COR --> STK[054 Streak state machine]
  TZ --> STK
  FC & STK --> RBI[057 Rule-based insights]
  PO -.bpmFlat.-> RBI
  LZ --> AC[056 Accessible charts]
  SL --> NDJ[058 NDJSON streaming]
  CAP -.429 before first byte.-> NDJ
  SEQ --> POS[059 Contiguous positions]
  PAR --> AON[060 All-or-nothing approvals]
  TI -.ownsAll.-> AON
  MM --> LAZY[061 Lazy fn breaks a cycle]
  COR --> LAZY
  NDJ --> SSE[062 SSE relay]
  ISS --> SSE
  SEC -.LLM05.-> MD[063 Safe model markdown]
  SSE --> MD
  PR37 -.data not instructions.-> CTX[064 Opt-in personal context]
  TI -.scopes.-> CTX
  SEC -.LLM01/02.-> CTX
  NEON --> TX[065 Serverless transactions]
  PGL -.masked.-> TX
  SC --> ALW[066 Sign-up allowlist]
  OPT --> GC[067 GET cache + dedupe]
  LZ --> KR[068 History routing + kept pages]
  GC --> KR
  KR --> CQ[069 Container queries]
  DT --> TR[070 Theme rooms + CSP hash]
  SEC -.CSP.-> TR
  PE --> GLS[071 WebGL shader scenes]
  CV -.replaced by.-> GLS
  GLS --> GW2[072 Gerstner + fbm]
  PWA --> SWQ[073 SW read cache + tick queue]
  OPT --> SWQ
  TI --> ACC[074 Export + cascade delete]
```

| # | Concept | One-line why | Link |
|---|---|---|---|
| 001 | TypeScript for JS devs | One language end to end; Zod types shared web and api | [001](001-typescript-for-js-devs.md) |
| 002 | Modular monolith | Clean module walls without microservice ops cost | [002](002-modular-monolith.md) |
| 003 | Docker and Compose | Same build on CI and the VM, one command to run all services | [003](003-docker-and-compose.md) |
| 004 | Caddy reverse proxy + HTTPS | Free automatic TLS and security headers in front of the API | [004](004-caddy-reverse-proxy-https.md) |
| 005 | DNS and DuckDNS | A free name for the VM's IP, needed for HTTPS and passkeys | [005](005-dns-and-duckdns.md) |
| 006 | Oracle Always Free VM | ₹0 server with 4 ARM cores and 24 GB RAM | [006](006-oracle-always-free-vm.md) |
| 007 | LLM gateway / adapter | Swap Gemini for Groq in one file; caps keep cost at ₹0 | [007](007-llm-gateway-adapter-pattern.md) |
| 008 | Agent tool loop | How an agent actually reads and changes app data | [008](008-agent-tool-loop.md) |
| 009 | Agent state + ADK sessions | The interviewer must remember where it is in the round | [009](009-agent-state-adk-sessions.md) |
| 010 | TDD red-green-refactor | Every feature starts with a failing test | [010](010-tdd-red-green-refactor.md) |
| 011 | PWA, service workers, push | Installable app with offline ticks and reminders | [011](011-pwa-service-workers-push.md) |
| 012 | Passkeys / WebAuthn | Phishing-proof sign-in with no password to leak | [012](012-passkeys-webauthn.md) |
| 013 | Spaced repetition | Review right before you forget: 1/3/7/21/45 days | [013](013-spaced-repetition.md) |
| 014 | Events and outbox | A tick reliably updates streaks, insights and reminders | [014](014-events-and-outbox.md) |
| 015 | Design tokens + theming | One source of colours; theme and accent switch with no flash | [015](015-design-tokens-theming.md) |
| 016 | OWASP Top 10:2025 + LLM | The attack list and this app's defence for each | [016](016-owasp-top10-2025.md) |
| 017 | Glass materials + backdrop-filter | Readable frosted surfaces over scenes, solid when blur is off | [017](017-glass-materials-backdrop-filter.md) |
| 018 | Liquid Glass refraction | Apple's floating-control material, full in Chromium, safe fallback elsewhere | [018](018-liquid-glass-refraction.md) |
| 019 | Springs + animation performance | Physical-feeling motion that stays inside the 16.7 ms frame | [019](019-springs-and-animation-performance.md) |
| 020 | Canvas animation loop | rAF at ~30 fps, DPR cap 2, particles by viewport area, stops when the tab is hidden | [020](020-canvas-animation-loop.md) |
| 021 | Serverless functions on Vercel | Hono API as a ₹0 function in sin1, with SPA rewrites, headers and a daily cron | [021](021-serverless-functions-vercel.md) |
| 022 | Env vars and secrets | Public repo, so secrets live only in Vercel scopes and get rotated on any leak | [022](022-environment-variables-and-secrets.md) |
| 023 | Neon serverless Postgres | Free Postgres that sleeps when idle; pooled URL for functions, direct for migrations | [023](023-neon-serverless-postgres.md) |
| 024 | Drizzle ORM + migrations | Schema in TS, `drizzle-kit generate` → SQL, same files for tests and prod | [024](024-drizzle-orm-and-migrations.md) |
| 025 | PGlite test database | Real Postgres in WASM: fast, free tests that spend no Neon hours | [025](025-pglite-test-database.md) |
| 026 | package.json `exports` conditions | `source` → TS for local tools, `default` → built JS for Node on Vercel | [026](026-package-exports-conditions.md) |
| 027 | Tenant isolation by userId | Every query scoped; foreign rows return 404 not 403; parent ids ownership-checked | [027](027-tenant-isolation-userid-scoping.md) |
| 028 | Session cookies + Better Auth | Opaque HttpOnly/SameSite cookie backed by a DB row, so sign-out revokes instantly; scrypt hashes | [028](028-session-cookies-better-auth.md) |
| 029 | TOTP two-factor | HMAC of a shared secret per 30 s; session only after the code; DB rate limit gives 429 | [029](029-totp-two-factor.md) |
| 030 | AuthGate pattern | loading / signed-out / signed-in switch in the UI; the server still enforces with requireUser | [030](030-auth-gate-pattern.md) |
| 031 | Optimistic UI + undo | Tick flips instantly, reverts with an alert on failure; idempotent complete/uncomplete; "today" in IST from an injected clock | [031](031-optimistic-ui-and-undo.md) |
| 032 | Progressive enhancement + capability gating | Static CSS scene first; canvas only after idle and only if motion, Save-Data, cores and memory allow | [032](032-progressive-enhancement-capability-gating.md) |
| 033 | Time zones: IST date from UTC | Add +5:30 then read UTC fields; IST midnight is 18:30Z; drives `seasonFor` | [033](033-time-zones-ist-date-from-utc.md) |
| 034 | Reschedule bin-filling | Missed tasks fill forward under the 120-min cap, skip rest days, cascade in order, keep `originalDate`; rerun = no-op | [034](034-reschedule-capacity-bin-filling.md) |
| 035 | Idempotent seeding | Second `POST /plan/seed` returns 200 and the same plan; unique `(user_id, name)` stops a racing duplicate | [035](035-idempotent-seeding.md) |
| 036 | Batched `UPDATE … FROM (VALUES …)` | One statement per 1000 moved tasks instead of N round trips; typed casts; still `user_id`-scoped | [036](036-batched-update-from-values.md) |
| 037 | Tool allowlist + proposals | Runner refuses tools not on the agent allowlist; write tools return proposals; user text escaped inside `<data>` | [037](037-tool-allowlist-and-proposals.md) |
| 038 | YIN pitch detection | Normalised self-difference, first dip under 0.15, parabola between samples; silence/noise → `null`; tuner within ±5 cents | [038](038-yin-pitch-detection.md) |
| 039 | Web Audio lookahead scheduling | 25 ms timer books every beat in the next 100 ms on the audio clock; grid by beat index; gain envelope click | [039](039-web-audio-lookahead-scheduling.md) |
| 040 | Fixed-interval scheduler | `Scheduler.next`: 1/3/7/21/45, 3 and 7 snap to Sunday, 45 → monthly pool on first Sunday, miss → +1; FSRS swaps in later | [040](040-fixed-interval-scheduler.md) |
| 041 | Seeded deterministic shuffle | FNV-1a hash of `userId\|date` seeds mulberry32 → same 5 cumulative cards all day, new set tomorrow | [041](041-seeded-deterministic-shuffle.md) |
| 042 | Stateless services | Agents keep nothing; TS API sends history per turn and owns caps, so cold starts lose nothing | [042](042-stateless-services.md) |
| 043 | Proposals: agent proposes, user approves | `pending → approved/rejected`; claim with `UPDATE … WHERE status='pending' RETURNING`, 0 rows → 409, so double approve is safe | [043](043-proposals-approve-reject.md) |
| 044 | Daily usage caps in the DB | Count today's IST `agent_runs` before calling; 40 req / 200k tokens → 429; error runs count; memory caps reset on cold start | [044](044-daily-usage-caps-in-db.md) |
| 045 | Calling an internal service safely | `x-internal-token`, 10 s `AbortSignal.timeout`, Zod reply; typed errors → 429 / 502 / 503 with fixed messages | [045](045-calling-internal-service-safely.md) |
| 046 | Ordering ties: identity `seq` | Same-`now` rows tie on `created_at`; `GENERATED ALWAYS AS IDENTITY` keeps insert order | [046](046-ordering-ties-identity-seq.md) |
| 047 | Progressive overload as a pure function | 3 clean at same BPM → +5 (≤ target); sloppy → last clean − 5 (≥ 20); `bpmFlat` over 14 days; no I/O, table tests | [047](047-progressive-overload-pure-function.md) |
| 048 | Lazy-loading a heavy library | alphaTab via `import()` only after click; fonts copied to `/alphatab/font/` at build; `useWorkers: false` keeps the CSP unchanged | [048](048-lazy-loading-heavy-library.md) |
| 049 | Agent registry + plan → tasks | One `AgentDefinition` per agent with its own tool allowlist; approved plan → find-or-create Guitar track, tasks from tomorrow IST + offset | [049](049-agent-registry-plan-to-tasks.md) |
| 050 | Passkeys with Better Auth | `rpID` = hostname of `BETTER_AUTH_URL`; register needs a session, authenticate doesn't; origin + challenge make it phishing-proof | [050](050-passkeys-webauthn-better-auth.md) |
| 051 | Safe backfill migration | Add nullable → `UPDATE` backfill → `SET NOT NULL`; unique `(track_id, key)` keeps 409 true under races | [051](051-safe-backfill-migration.md) |
| 052 | Slugs as keys | Label "Deep work" → key `deep-work`; same slug on a track → 409; empty slug → 409 | [052](052-slugs-as-keys.md) |
| 053 | EWMA pace + percentile forecast | α = 2/15 over 14 available days; finish = ceil(remaining/pace) skipping rest days; p75 early, p25 late; pace 0 → `null` (no infinite loop) | [053](053-ewma-pace-percentile-forecast.md) |
| 054 | Streak state machine | active / rest / frozen / missed; every 7th active day earns a freeze (max 2); misses consume oldest-first; only missed breaks | [054](054-streak-state-machine-freezes.md) |
| 055 | Compute-on-read vs projections | Insights read via module `index.ts` and run pure functions; add projection tables only after a measured slow read | [055](055-compute-on-read-vs-projections.md) |
| 056 | Accessible charts | Title = the question; SVG `aria-hidden` + `<details>` "Show data" table; Recharts lazy-loaded as its own chunk | [056](056-accessible-charts.md) |
| 057 | Rule-based insights | Rules return `{type, severity, data}`; web owns the English templates; AI may phrase later, never decides | [057](057-rule-based-insights.md) |
| 058 | NDJSON streaming from FastAPI | Caps and auth checked before the first byte (429 not a broken 200); `\S+\s*\|\s+` chunks keep every space | [058](058-ndjson-streaming-fastapi.md) |
| 059 | Contiguous positions (Kanban) | 0..n-1 per column; splice at clamped target, renumber new and old column | [059](059-ordered-lists-contiguous-positions.md) |
| 060 | All-or-nothing approvals | `ownsAll` before claiming; one foreign/missing task → 404, nothing moves, still pending | [060](060-all-or-nothing-approvals.md) |
| 061 | Lazy function breaks a module cycle | `lateInsights` arrow reads `insights` at call time, so interview can be built first | [061](061-lazy-function-breaks-circular-dependency.md) |
| 062 | SSE relay: NDJSON → Server-Sent Events | Pull the first event before any byte (429/502 still possible); mid-stream → `event: error`; POST + `fetch` reader since EventSource is GET-only | [062](062-sse-relay-ndjson-to-browser.md) |
| 063 | Rendering untrusted model markdown | LLM05: react-markdown + rehype-sanitize, no rehype-raw; https-only links with `rel="noopener noreferrer"` | [063](063-rendering-untrusted-model-markdown.md) |
| 064 | Opt-in personal context | "Use my data" off by default; `<context>` JSON scoped by userId, inside `<data>` as data; store only the user's text (LLM01/02) | [064](064-opt-in-personal-context.md) |
| 065 | Postgres transactions on serverless | `neon-http` = one HTTP request per query, no `BEGIN…COMMIT`; `neon-serverless` `Pool` over WebSocket keeps a session; cached per warm instance | [065](065-postgres-transactions-on-serverless.md) |
| 066 | Sign-up allowlist (Better Auth before-hook) | `hooks.before` on `/sign-up/email` checks `ALLOWED_EMAILS` (trimmed, lowercase) → 403 before any row; empty list = nobody | [066](066-sign-up-allowlist-before-hook.md) |
| 067 | In-memory GET cache | Cache the `Promise<Response>` 30 s (dedupes in-flight), `clone()` per caller; writes clear their segment, `today`/`tasks`/`plan` together; errors never cached | [067](067-in-memory-get-cache-dedupe-invalidation.md) |
| 068 | History routing + kept-mounted lazy pages | `pushState`/`popstate` instead of a router; `Kept` mounts on first visit then toggles `hidden`; `React.lazy` chunks per page | [068](068-history-routing-kept-mounted-lazy-pages.md) |
| 069 | Container queries + 12-column grid | `.main` is an inline-size container; at ≥ 900px `.stack` = `repeat(12, minmax(0, 1fr))`, `.span-4/6/8`; 1280px cap | [069](069-container-queries-12-column-grid.md) |
| 070 | Theme rooms + CSP-hashed pre-paint script | `data-mode`/`data-accent`/`data-room` on `<html>` swap tokens; inline head script sets them before paint; CSP allows it only by sha256 | [070](070-theme-rooms-data-attributes-csp-hash.md) |
| 071 | WebGL full-screen shader scenes | One triangle + a fragment shader per world; `uTime`/`uResolution`/`uDensity`; `sceneMode` full / reduced (0.4, 0.5×, 24 fps) / still; Canvas-2D fallback | [071](071-webgl-fullscreen-shader-scenes.md) |
| 072 | Gerstner waves + procedural nature | Sum of 8 Gerstner waves raymarched for the sea; hashed cells for snow/leaves/rain; fbm, domain warp and ridged noise for clouds, mist, aurora | [072](072-gerstner-waves-and-procedural-nature.md) |
| 073 | Service-worker read cache + offline tick queue | Allow-listed `GET /api` network-first into `pgt-api`; offline ticks in `pgt-tick-queue`, replayed in order on start and `online`; install via Chrome/Edge icon or iOS Add to Home Screen | [073](073-pwa-service-worker-offline-tick-queue.md) |
| 074 | Account export + cascade delete | `GET /export` = every table `where user_id`, no secrets; `DELETE /account` needs your exact email; one `users` delete, `ON DELETE CASCADE` does the rest | [074](074-account-export-and-cascade-delete.md) |
| 075 | Instant reload | Signed-in hint renders the app at once; allow-listed GETs saved in `pgt-read:*`, refreshed in the background, `DATA_REFRESHED` swaps changes in; idle preload of page chunks | [075](075-instant-reload-stale-while-revalidate.md) |
| 076 | Module store + useSyncExternalStore | Timer and metronome live outside React so they keep running when you leave Studio; elapsed = banked + now − startedAt | [076](076-module-store-usesyncexternalstore.md) |
| 077 | Acting agent: tool loop + proposals | Chat assistant calls `propose_roadmap_changes` etc.; you approve in chat; API applies ops (updates first, deletes highest-first). Gemini free tier, own loop instead of ADK | [077](077-acting-agent-tool-loop-and-proposals.md) |
| 078 | Game loop: pure rules + rAF | Bubble pop rules are pure functions (`step`, `pop`, `spawn`); rAF supplies elapsed time; random and time are injected so tests need no browser | [078](078-game-loop-pure-rules-raf.md) |
| 079 | Photo texture + wind shader | Sakura scene samples a real photo in the fragment shader, shifts the sample by noise × wind on the canopy only, petals drawn on top | [079](079-photo-texture-wind-shader.md) |
