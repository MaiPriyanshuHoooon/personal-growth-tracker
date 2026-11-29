---
description: Fix a bug test-first
argument-hint: <bug description>
---
Bug: $ARGUMENTS

1. Find the root cause; grep every caller of the function involved.
2. Extend the nearest existing table-driven test with a case that reproduces it; confirm it fails.
3. Fix at the shared point all callers route through.
4. `npm run typecheck && npm test`, then commit `fix: ...` and push.
