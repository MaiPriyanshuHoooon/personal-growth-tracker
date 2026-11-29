# E002 · Peer dependency ERESOLVE

⭐ Key: **A tool that plugs into another tool (typescript-eslint into TypeScript) caps which versions it accepts. Bump the host only when the plugin allows it.**

## Symptom
Locally, after TypeScript 7 got installed, and again on the Dependabot PR in CI:
```text
npm error code ERESOLVE
npm error ERESOLVE could not resolve
npm error While resolving: typescript-eslint@8.x
npm error Found: typescript@7.x
npm error Could not resolve dependency:
npm error peer typescript@">=4.8.4 <6.1.0" from typescript-eslint
```

## Root cause
- `peerDependencies` say "I run inside your copy of X, and only these versions of it". typescript-eslint 8 caps TS below 6.1.0.
- npm 7+ enforces peer ranges, so TS 7 can't satisfy the range and the install fails.
- Dependabot doesn't check peers of *other* packages before it opens a PR, so the major bump broke `npm ci` in CI.

## Fix
Before (`package.json`):
```json
"typescript": "^7.0.0"
```
After: pin inside the supported range, and stop Dependabot from proposing TS majors:
```json
"typescript": "~6.0.3"
```
```yaml
# .github/dependabot.yml
ignore:
  - dependency-name: typescript
    update-types: ["version-update:semver-major"]
```
- The hold is logged in [`docs/tech-debt.md`](../../docs/tech-debt.md). Lift it once typescript-eslint supports TS 7.
- `~` allows patch updates only (6.0.x). `^` would allow 6.x, which could still go past `<6.1.0`.

## How to spot it next time
- `ERESOLVE` together with `peer ... from <plugin>`: read the quoted range, then compare it with the installed version of the host.
- `npm view typescript-eslint peerDependencies` shows the range before you bump.
- Don't reach for `--legacy-peer-deps`. It hides the error, and lint can then break at runtime.

## Guarding test
- CI `npm ci` on every PR is the test. It fails on any peer conflict.
- Config guard: [`.github/dependabot.yml`](../../.github/dependabot.yml).

## Self-quiz
1. Why `~6.0.3` and not `^6.0.3`?
2. Why is `--legacy-peer-deps` the wrong fix?

<details><summary>Answers</summary>

1. `^` allows any 6.x, including 6.1+, which is outside typescript-eslint's `<6.1.0`. `~` stays on 6.0.x.
2. It skips the check, but the plugin still can't run on the unsupported TS. You'd swap an install error for lint crashes or wrong results.
</details>
