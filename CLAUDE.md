# Personal Growth Tracker — project rules

Start here: `docs/HANDOFF.md` (current state + next steps). Full plan: `docs/plan.md`. Phase tracker: `docs/roadmap.md` (update it with every commit that finishes a box).

## Layout
- `apps/web` React + Vite + TS PWA (view only, no business logic)
- `apps/api` Hono + TS API and worker. Modules in `src/modules/<m>/`; other modules import only `<m>/index.ts`
- `apps/agents` Python 3.12 + uv: FastAPI + Google ADK, internal only
- Hosting: Vercel Hobby (web + Hono function) + Neon Postgres. No long-running worker; daily jobs are Vercel Crons
- `packages/contracts` Zod DTOs shared by web and api
- `packages/design-tokens` single source of theme tokens
- `learn/` one concept per file for Priyanshu, `docs/` spec, HLD, LLD, ADRs, diagrams

## Commands
- `npm run dev` · `npm test` · `npm run typecheck` · `npm run lint` · `npm run e2e`
- Agents: `cd apps/agents && uv run pytest`

## Hard rules
- No comments in code. Names carry meaning; debt notes go to `docs/tech-debt.md`.
- TDD: failing test first, then minimal code, then refactor.
- Tests: extend an existing table-driven case (`it.each`, `pytest.mark.parametrize`) before adding a new test.
- Every DB query is scoped by `userId`. Deny by default. Validate every input with Zod at the boundary.
- No secrets in code, prompts, logs or the client bundle.
- Components read design tokens only, never raw colours.
- Motion: transform and opacity only; respect reduced motion.
- Agents propose, the user approves, for any write to plans or any delete.
- ₹0 budget. Never upgrade a plan, add a payment method or enable a paid add-on. If something would cost money, stop and ask Priyanshu.
- Save free quotas. Tests never call live services: Gemini, Neon, Vercel, Telegram and email are mocked, and DB tests use PGlite. Deploy to Vercel only at the end of a milestone (or to verify a deploy fix), and keep smoke tests to a few curls. Live Gemini evals run only when Priyanshu asks.

## Workflow
- Feature: `/feature <name>` (orchestrator = main session on Opus).
- Subagents: test-writer, reviewer, security-auditor, concept-teacher on Opus; implementer, ui-builder on Sonnet.
- Per feature: tests only (RED → GREEN). Reviewer and security-auditor run once at the end (M7), not per feature.
- Commit after every feature and fix (Conventional Commits, author Priyanshu Malik, no Claude attribution), then `git push`.
- New concept worth learning → add `learn/NNN-slug.md` and link it from `learn/000-index.md`.
- Every real error hit while building (build, test, deploy, runtime, security) → add `learn/errors/ENNN-slug.md`: symptom (exact message), root cause, fix, how to spot it next time, the test that now guards it. Link it from `learn/errors/000-index.md`.
- Report progress as a table: step | agent | status | commit.

## Communication (mirrors Priyanshu's global rules, so cloud sessions follow them too)
- Replies that report a result start with "Hey Priyanshu,".
- Concise, compressed bullets. First line `⭐ Key:` with the most important point in bold.
- Progress as tables. Concepts and architecture with diagrams (Mermaid inline, `.excalidraw` for lasting ones).
- Anything that needs Priyanshu (account, key, login, approval) goes in a "🙋 You do" table right away.
- Never add Claude/Anthropic attribution to commits or PRs.
