# E028 · Commit rejected by tests that were written while its hook ran

⭐ Key: **The pre-commit hook tests the working tree, not just what you staged. New failing (RED) tests written while the hook ran got picked up and failed the M4 commit.**

## Symptom
The M4 commit stopped in the pre-commit hook, and `HEAD` did not move:
```text
Tests  64 failed | 3012 passed (3076)
```
The push after it silently did nothing, because `git commit … | tail -4 && git push` takes the exit code from `tail`, not `git commit`.

## Root cause
- `.githooks/pre-commit` runs `npm test` on the whole working tree, so it also sees files that are not staged.
- While the hook was running, a second agent started writing the M1 failing tests. Vitest found those half-written files and ran them.
- Piping `git commit` into `tail` hid the failure from the `&&` chain.

## Fix
- Wait until the hook finishes and `HEAD` has moved before starting the next feature's RED tests.
- Check the commit's own exit status (`set -o pipefail`, or no pipe), then check `git log -1`.

## How to spot it next time
- After a commit with a hook, confirm `git log --oneline -1` shows the new commit before you report it as pushed.
- If the failures are in test files that belong to the next feature, the cause is this race, not the code being committed.

## Guard
Process rule, not a test: one commit hook at a time, and no RED tests while it runs.
