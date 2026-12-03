# E044 · CI red: ruff E501 in the agents service

- **Symptom:** the CI `agents` job fails at `uv run ruff check` with `E501 Line too long (166 > 100) --> agents_svc/tools.py:53:101`. The web and API jobs pass.
- **Root cause:** the pre-commit hook lints only TypeScript (typecheck, eslint, vitest related). A Python edit made in a hurry wasn't run through ruff locally, and the longer tool description went past the 100-column limit.
- **Fix:** split the string into two adjacent literals (Python joins them), then `uv run ruff check && uv run pytest -q`.
- **Spot it next time:** after any edit under `apps/agents`, run `cd apps/agents && uv run ruff check` before committing.
- **Guard:** CI's `ruff check` step, which is what caught it.
