# learn/errors index

One file per error we hit. Each has the exact symptom, root cause, before/after fix, how to spot it, the guarding test and a 2-question quiz.

| # | Error | One-line lesson | Link |
|---|---|---|---|
| E001 | PORT env collision | Generic env names leak between processes; use `API_PORT` parsed with zod | [E001](E001-port-env-collision.md) |
| E002 | Peer dependency ERESOLVE | typescript-eslint caps TS; pin `~6.0.3` and hold TS majors in Dependabot | [E002](E002-peer-dependency-eresolve.md) |
| E003 | Secret "Bearer undefined" | Unset secret became a guessable string; fail closed, `timingSafeEqual` | [E003](E003-secret-bearer-undefined.md) |
| E004 | ESM missing file extension | Node ESM needs `.js` on relative imports; Vercel keeps specifiers as written | [E004](E004-esm-missing-file-extension.md) |
| E005 | CSS cascade layers | Unlayered CSS beats `@layer utilities`; keep custom CSS in base/components | [E005](E005-css-cascade-layers.md) |
| E006 | Invisible focus ring | Ring matched its background; dedicated `--tint-ring` tested at ≥ 3:1 | [E006](E006-invisible-focus-ring.md) |
| E007 | Unescaped regex in test helper | `rgba(...)` parens broke the pattern; watch tests fail for the right reason | [E007](E007-regex-unescaped-test-helper.md) |
| E008 | Vercel subdomain taken | `*.vercel.app` is global; `curl -sI` and read `x-vercel-error` first | [E008](E008-vercel-subdomain-taken.md) |
| E009 | Vercel Git connect failed | Needs a GitHub login connection and the Vercel App granted on the repo | [E009](E009-vercel-git-connect-failed.md) |
| E010 | Lint scanning build output | ESLint ignores its own list, not `.gitignore`; ignore `.vercel/` and `.neon/` | [E010](E010-lint-scanning-build-output.md) |
| E011 | Vercel function hangs | Default export gets legacy `(req, res)`; export Web `GET`/`POST`/... instead | [E011](E011-vercel-function-hangs-default-export.md) |
| E012 | Nested API paths 404 | `[[...route]]` is Next-only; `api/index.ts` + rewrite `/api/(.+)` → `/api` | [E012](E012-vercel-nested-api-paths-404.md) |
| E013 | PgliteDatabase not assignable | Default schema generic is `Record<string, never>`; type as `PgDatabase<PgQueryResultHKT, typeof schema>` | [E013](E013-pglite-db-not-assignable-pgdatabase.md) |
| E014 | TS-source package at runtime | Vercel can't load `.ts` from `node_modules`; build contracts to `dist`, `source` condition for dev | [E014](E014-ts-source-workspace-package-at-runtime.md) |
| E015 | TS5011 rootDir must be set | Set `rootDir: "src"` with `outDir` so output matches `exports`; delete stray `dist/src` | [E015](E015-tsc-rootdir-must-be-set.md) |
| E016 | `json()` on 204 | 204 has no body; return `undefined` before parsing JSON in `payloadOf` | [E016](E016-json-parse-on-204-no-content.md) |
| E017 | PGlite auth test timeout | PGlite boot + scrypt under parallel load passes 5 s; api `testTimeout: 20_000` | [E017](E017-pglite-auth-test-timeout-under-load.md) |
| E018 | Lint scans agent worktree | `.claude/worktrees/` holds a second repo copy; ignore it in ESLint and git | [E018](E018-lint-scans-agent-worktree.md) |
| E019 | Optional prop rejects `undefined` | TS2379 + `exactOptionalPropertyTypes`: source has `key: undefined` → type it `key?: T \| undefined` | [E019](E019-optional-prop-explicit-undefined.md) |
| E020 | Timeouts from parallel suites | Passes alone, fails in full run at load ~23; check `uptime`, run one suite at a time | [E020](E020-test-timeouts-from-parallel-suites.md) |
| E021 | Contracts entry missing in fresh worktree | `dist/` is gitignored; api tests need `contracts/dist/index.js`; run `npm run build` after checkout | [E021](E021-contracts-dist-missing-fresh-worktree.md) |
| E022 | `PlanResponse.parse` undefined | api tests load stale contracts `dist`; `npm -w packages/contracts run build` after adding an export | [E022](E022-api-tests-read-stale-contracts-dist.md) |
| E023 | `_first` defined but never used | No `varsIgnorePattern` here, so `_` exempts nothing; restructure (`slice`, use the field) | [E023](E023-underscore-unused-rest-sibling.md) |
| E024 | `Element type is invalid … got: undefined` | macOS is case-insensitive: `metronome.ts` shadowed `Metronome.tsx`; renamed the pure module to `tempo.ts` | [E024](E024-case-insensitive-module-collision.md) |
| E025 | Fixture had the wrong weekday | Tue + 7 = Tue → Sunday is 12-20 not 12-13; check fixture dates with `date -d` | [E025](E025-test-fixture-wrong-weekday.md) |
| E026 | Contracts unresolved after `npm ci` | `npm ci` builds nothing; run `npm -w packages/contracts run build` before tests (see E022) | [E026](E026-contracts-unresolved-after-npm-ci.md) |
| E027 | `_agent` never used when omitting a key | Same family as E023; `_` exempts nothing here; spread into `Record<string, unknown>` then `delete` | [E027](E027-underscore-unused-destructure-omit.md) |
| E028 | `Tests 64 failed` in pre-commit, `HEAD` unchanged | RED tests written while the hook ran; piping `git commit` into `tail` hid the exit code | [E028](E028-red-tests-written-during-precommit-hook.md) |
| E029 | `column "label" … contains null values` | drizzle-kit wrote `ADD COLUMN … NOT NULL` on a table with rows; hand-edit to nullable → backfill → `SET NOT NULL` | [E029](E029-drizzle-not-null-column-on-existing-rows.md) |
| E030 | Streak freeze fixtures wrong twice | A 7th active day after a miss still earns a freeze; check hand-computed fixtures with a throwaway reference implementation (family of E025) | [E030](E030-streak-freeze-fixture-miscount.md) |
| E031 | Default param swallowed `undefined` | `(x = LIMITS)` makes `f(undefined)` use LIMITS; type `x?:` and pass the default at the call site | [E031](E031-default-param-swallows-explicit-undefined.md) |
| E032 | Flaky order from one proposal | `ORDER BY due_on, id` tie-broke on random UUIDs (~50% red); order by `created_at, id`, insert one at a time | [E032](E032-flaky-order-random-uuid-tiebreak.md) |
| E033 | Body is unusable: already been read | `expectProblem` ran `res.json()`, then `res.text()` read it again; guard `if (!res.bodyUsed)` or `res.clone()` | [E033](E033-response-body-already-read.md) |
| E034 | No transactions support in neon-http driver | Tests used PGlite (has transactions), prod used neon-http (none); switch `getDb` to neon-serverless `Pool` | [E034](E034-neon-http-no-transactions.md) |
| E035 | Gemini model no longer available to new users | Default `gemini-2.5-flash` retired for new keys → 500 on every live turn; default to `gemini-3.5-flash` (3.8 was overloaded and rate-limited on free tier), override with `GEMINI_MODEL` | [E035](E035-gemini-model-retired.md) |
| E036 | Local dev: every /api call 500, log says `Error undefined` | Dev API had no `DATABASE_URL`/`BETTER_AUTH_SECRET`/`ALLOWED_EMAILS`; `server.ts` loads gitignored `.env.development.local` and falls back to persisted PGlite (`mkdirSync` first, else ENOENT); never print secret values | [E036](E036-local-dev-500-missing-env-and-db.md) |
| E037 | Test workers at 12 GB, swap full, hook timeouts | No test closed its PGlite; migrate once and clone with `loadDataDir`, `closeTestDbs()` in a setup-file `afterEach`, template warmed in `beforeAll` | [E037](E037-test-workers-12gb-unclosed-pglite.md) |
| E038 | Scenes static on phones; leaves/sunset missing on another laptop | Gate froze every screen under 768 px; no WebGL → bare 2D fallback. Phones animate now, fallback draws sun, leaves, ribbons | [E038](E038-scenes-static-on-phones-and-missing-without-webgl.md) |
| E039 | Dropdown options white until hovered (Windows) | Translucent select background + white text; options get opaque `--canvas-raised` + `--label-1` | [E039](E039-select-options-white-on-windows.md) |
| E040 | Track names one letter per line on phones | Flex child with `min-width: 0` lost to three buttons; actions wrap to their own line, name keeps 12ch | [E040](E040-text-one-letter-per-line-on-phones.md) |
| E041 | `./BubblePop` imported the wrong file | Case-insensitive macOS disk: `bubblePop.ts` vs `BubblePop.tsx`; rules renamed `bubbleRules.ts` | [E041](E041-case-only-filename-clash-on-macos.md) |
| E042 | Chat bubbles invisible; error card under "Use my data" | `practice.css` loaded later won the tie; chat page was 100dvh below a 138px header; failed send duplicated on retry | [E042](E042-chat-bubbles-lost-to-shared-css-and-page-overflow.md) |
| E043 | Cherry blossom tree looked blurred | Tree sat under the frosted sidebar, scene rendered at 0.6×, heavy scrim; tree moved right, 0.75×, lighter sakura scrim | [E043](E043-sakura-tree-hidden-and-soft.md) |
| E044 | CI red: ruff E501 in agents | Pre-commit hook lints only TS; a long Python string slipped through; split the literal and run `uv run ruff check` after agents edits | [E044](E044-agents-ruff-line-length-in-ci.md) |
| E045 | Every page squeezed into a narrow column on laptop, changing on refresh | `.main:has(> .page-chat)` matched the hidden kept-mounted chat page; added `:not([hidden])` | [E045](E045-hidden-chat-squeezes-every-page.md) |
| E046 | Text unreadable on Cherry blossom and bright scenes; Bubble pop showed the page through | Cards ~5% white with no blur; added `--veil` (72% canvas + blur), text halo, heavier sakura scrim, opaque game | [E046](E046-text-lost-on-bright-scenes.md) |
