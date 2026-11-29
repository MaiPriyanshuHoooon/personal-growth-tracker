---
description: Orchestrate one feature through the TDD pipeline with subagents
argument-hint: <feature name and short scope>
---
Feature: $ARGUMENTS

Run as orchestrator (main session). For each step, delegate with the Agent tool and wait for its result before the next.

1. Read `docs/plan.md` and `docs/roadmap.md`; restate scope and acceptance criteria in 3 bullets.
2. test-writer: write failing tests for the acceptance criteria. Run them; confirm they fail for the right reason.
3. implementer (backend/domain) or ui-builder (UI): make the tests pass with minimal code.
4. reviewer: correctness and over-engineering review; apply fixes it confirms.
5. security-auditor: only if auth, data access, input handling, headers or AI are touched.
6. concept-teacher: add learn/ files for new concepts introduced.
7. Run `npm run typecheck && npm test`. Tick the box in `docs/roadmap.md`. Commit, push.
8. Report a table: step | agent | status | commit. Then a "🙋 You do" table if anything needs Priyanshu.
