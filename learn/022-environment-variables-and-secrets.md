# 022 Environment variables and secrets

⭐ Key: **Secrets are set in the Vercel dashboard and read on the server through `process.env`. They never go in git, chat or the browser bundle, and a leaked secret gets rotated straight away, not just deleted.**

## What it is
- **Env var**: a named value that the process gets from outside the code (`process.env.DATABASE_URL`). The same code runs everywhere, and only the config changes.
- **Secret**: an env var that grants access (DB URL, `CRON_SECRET`, `BETTER_AUTH_SECRET`, Gemini key). Anyone who has it can act as the app.
- **Vercel scopes**: each var is set for **Production** (`main`), **Preview** (other branches) and/or **Development** (`vercel env pull`). A var marked **Sensitive** can't be read back after you save it, only overwritten, and it exists only in Production and Preview.

## Why we use it here
- The repo is **public**, so anything committed is published, and bots scan GitHub for keys within minutes. Gitleaks in CI blocks the push.
- With separate scopes, a preview build never touches the production DB or production keys.

## Diagram
```mermaid
flowchart LR
  GEN["openssl rand -hex 32"] --> DASH[Vercel dashboard<br/>Sensitive, Prod/Preview]
  DASH -->|injected at runtime| FN["Function: process.env.X"]
  DASH -.vercel env pull.-> LOCAL[.env.local<br/>gitignored]
  FN -. never .-> BUN[Browser bundle]
  VITE["VITE_* vars"] -->|inlined at build| BUN
  GIT[(Public git)] -. never .- DASH
```

## How to
- New secret: `openssl rand -hex 32` gives 32 random bytes, which is 64 hex characters (256 bits). Paste it straight into the dashboard.
- Local: `vercel env pull .env.local`. `.gitignore` already blocks `.env` and `.env.*`, and only `.env.example` (names, no values) is committed.
- **DATABASE_URL** has the password inside it, so it is full read/write access to every row. Never paste it in chat, an issue, a screenshot or a log. Chat transcripts get stored and shared, so a pasted secret counts as leaked.
- **Rotating a leaked secret**: (1) make a new value (Neon: reset the role password; others: `openssl rand`), (2) update Vercel in every scope, (3) redeploy, because running deployments keep the old value, (4) revoke the old one, (5) check the logs for misuse. Removing a secret from git history doesn't un-leak it.

## Where it lives in this repo
- [.gitignore](../.gitignore): blocks `.env` and `.env.*`
- [apps/api/src/app.ts](../apps/api/src/app.ts): reads `process.env.CRON_SECRET`
- [.github/workflows/ci.yml](../.github/workflows/ci.yml): CI, with GitHub Actions secrets for the backup job

## Gotcha
- Vite inlines every `VITE_*` var into the JS that anyone can download. Only public values (for example the site URL) get that prefix.
- Changing a var does nothing until you redeploy. An unset var is `undefined`, so fail closed, for example `if (!secret) return 401`.

## Self-quiz
1. You pasted DATABASE_URL into a chat. Is deleting the message enough?
2. Why can't the Gemini key be a `VITE_GEMINI_KEY`?

<details><summary>Answers</summary>

1. No. Treat it as leaked: reset the Neon password, update Vercel, redeploy and check access.
2. `VITE_*` values get built into the public bundle, so anyone could read the key and use up the quota. Keys stay on the server, and the API calls Gemini for the browser.
</details>
