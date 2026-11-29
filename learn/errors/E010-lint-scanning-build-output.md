# E010 · Lint scanning build output

⭐ Key: **Generated folders go in `.gitignore` AND in every linter and test ignore list. Git ignoring a folder doesn't stop `eslint .` from scanning it.**

## Symptom
`git commit` was blocked by the pre-commit hook ([`.githooks/pre-commit`](../../.githooks/pre-commit) runs typecheck, lint, test):
```text
.vercel/output/static/assets/index-*.js
  1:1234  error  Expected an assignment or function call and instead saw an expression
          @typescript-eslint/no-unused-expressions
  ... (thousands more)
```

## Root cause
- A local `vercel build` (used to debug [E004](E004-esm-missing-file-extension.md)) wrote minified bundles into `.vercel/output/`.
- `npm run lint` is `eslint .`, which walks every file on disk. ESLint flat config doesn't read `.gitignore`.
- `.vercel` was already in [`.gitignore`](../../.gitignore), so git never showed it, but ESLint linted it.
- Minified code is full of `a&&b()` expressions, so `no-unused-expressions` fires thousands of times.

## Fix
Before ([`eslint.config.js`](../../eslint.config.js)):
```js
{ ignores: ["**/dist/**", "**/node_modules/**", "**/*.generated.*"] },
```
After:
```js
{ ignores: ["**/dist/**", "**/node_modules/**", "**/*.generated.*", ".vercel/**", ".neon/**"] },
```
- `.neon/` (Neon CLI state) was added at the same time, before it caused the same problem.

## How to spot it next time
- Lint errors pointing to `dist/`, `.vercel/`, `coverage/`, `*.min.js` or hashed `index-abc123.js` → a generated folder isn't ignored.
- After adding a tool that writes a folder, update three lists: `.gitignore`, `eslint.config.js` `ignores`, and Vitest `include` / `exclude` if it scans globs.
- Errors appear only after a local build, while CI (clean checkout) passes → untracked generated files.

## Guarding test
- The pre-commit hook itself: `npm run lint` must pass after a local `vercel build`.
- Config: [`eslint.config.js`](../../eslint.config.js) `ignores`.

## Self-quiz
1. `.vercel` is in `.gitignore`. Why did ESLint still read it?
2. Why did CI never catch this?

<details><summary>Answers</summary>

1. Flat-config ESLint uses only its own `ignores`. It doesn't read `.gitignore` unless you wire that in explicitly.
2. CI starts from a clean checkout, where `.vercel/` doesn't exist. Only machines that had run `vercel build` locally had the files.
</details>
