# Personal Growth Tracker — project rules

Full plan: `docs/plan.md`. Phase tracker: `docs/roadmap.md` (update it with every commit that finishes a box).

## Layout
- `apps/web` React + Vite + TS PWA (view only, no business logic)
- `apps/api` Hono + TS API and worker. Modules in `src/modules/<m>/`; other modules import only `<m>/index.ts`
- `apps/agents` Python 3.12 + uv: FastAPI + Google ADK, internal only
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

## Workflow
- Feature: `/feature <name>` (orchestrator = main session on Opus).
- Subagents: test-writer, reviewer, security-auditor, concept-teacher on Opus; implementer, ui-builder on Sonnet.
- Commit after every feature and fix (Conventional Commits, author Priyanshu Malik, no Claude attribution), then `git push`.
- New concept worth learning → add `learn/NNN-slug.md` and link it from `learn/000-index.md`.
- Report progress as a table: step | agent | status | commit.
