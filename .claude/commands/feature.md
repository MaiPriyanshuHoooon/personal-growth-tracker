---
description: Orchestrate one feature through the TDD pipeline with subagents
argument-hint: <feature name and short scope>
---
Feature: $ARGUMENTS

Reviewer and security-auditor do NOT run per feature (Priyanshu's choice, 30 Nov 2026). They run once in the final hardening milestone (M7) over the whole codebase.

Run as orchestrator (main session). For each step, delegate with the Agent tool and wait for its result before the next.

1. Read `docs/plan.md` and `docs/roadmap.md`; restate scope and acceptance criteria in 3 bullets.
2. test-writer: write failing tests for the acceptance criteria. Run them; confirm they fail for the right reason.
3. implementer (backend/domain) or ui-builder (UI): make the tests pass with minimal code.
4. concept-teacher: add learn/ files for new concepts introduced.
5. Run `npm run typecheck && npm test`. Tick the box in `docs/roadmap.md`. Commit, push.
6. Report a table: step | agent | status | commit. Then a "🙋 You do" table if anything needs Priyanshu.
