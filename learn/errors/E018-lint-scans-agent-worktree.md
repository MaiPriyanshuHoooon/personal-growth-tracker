# E018 · Lint scans a nested git worktree

⭐ Key: **Agent worktrees live in `.claude/worktrees/`, inside the repo, so ESLint must ignore that folder or every file fails with a tsconfigRootDir error.**

## Symptom
Pre-commit hook, `npm run lint`, once per file of the nested copy:
```text
.claude/worktrees/agent-…/apps/api/src/app.ts
  0:0  error  Parsing error: No tsconfigRootDir was set, and multiple candidate TSConfigRootDirs are present
```

## Root cause
- A subagent run with worktree isolation checks out a full second copy of the repo under `.claude/worktrees/<name>/`.
- ESLint's glob walks into it, and typescript-eslint finds two `tsconfig.json` roots for the same files.

```mermaid
flowchart LR
  L[eslint .] --> M[repo files: one tsconfig root ✅]
  L --> W[.claude/worktrees/*: second tsconfig root ❌]
  W --> E[Parsing error: tsconfigRootDir]
```

## Fix
- [`eslint.config.js`](../../eslint.config.js): add `".claude/worktrees/**"` to `ignores`.
- `.gitignore`: add `.claude/worktrees/` so a worktree is never committed.

## Spot it next time
- Lint errors whose paths start with `.claude/worktrees/`.
- The same can hit any tool that walks the tree (tsc `include`, test globs); check its ignore list too.

## Guard
`npm run lint` in the pre-commit hook and CI.
