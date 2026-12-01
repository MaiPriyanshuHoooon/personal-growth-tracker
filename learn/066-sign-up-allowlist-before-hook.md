# 066 Sign-up allowlist with a Better Auth before-hook

⭐ Key: **A `hooks.before` middleware runs before every Better Auth endpoint. On `/sign-up/email` it checks the email against `ALLOWED_EMAILS` and throws a 403 when it isn't listed. Empty or unset list = nobody can sign up (deny by default).**

## What it is
- `parseAllowedEmails(raw)` turns `"a@x.com, B@x.com"` into a lowercase `Set` and returns a checker `(email) => boolean`. It trims and lowercases on both sides, so `Owner@Example.com` matches.
- `hooks.before: createAuthMiddleware(async (ctx) => …)` runs before the endpoint handler. If it throws an `APIError("FORBIDDEN")`, Better Auth sends a 403 and never creates the user or session.
- `canSignUp` is an `AppOptions` field, so tests inject their own list instead of setting env vars.

## Why we use it here
- The app is public on Vercel but has one owner. Without the allowlist anyone could sign up and use the free Gemini quota.
- The error text is the same for every refused email ("Sign-up is not allowed"), so it doesn't reveal whether an account already exists.
- One check at the auth boundary, not a check in every route.

## Diagram
```mermaid
flowchart LR
  R["POST /api/auth/sign-up/email"] --> H{"hooks.before<br/>path = /sign-up/email?"}
  H -->|other path| E[Better Auth endpoint]
  H -->|yes| C{"canSignUp(email)?"}
  C -->|listed| E --> S[user + session cookie]
  C -->|not listed / list empty| F["403 Sign-up is not allowed"]
```

## Where it lives in this repo
- [apps/api/src/app.ts](../apps/api/src/app.ts): `parseAllowedEmails`, `canSignUp`, `hooks.before`
- [apps/api/src/auth.test.ts](../apps/api/src/auth.test.ts): "auth: sign-up allowlist" (listed → 200 + cookie, unlisted → 403 with no cookie, parsing table)

## Gotcha
- The hook only guards `/sign-up/email`. A new way to create users (social login, magic link) needs its own path in the check.
- `ctx.body?.email` can be missing or not a string, so it's wrapped in `String(… ?? "")`, which never matches a listed email.

## Self-quiz
1. `ALLOWED_EMAILS` is not set on Vercel. What happens on sign-up?
2. Why check in `hooks.before` and not after the user is created?

<details><summary>Answers</summary>

1. The Set is empty, so every email gets a 403. A missing setting fails closed.
2. "After" would already have written a user row and maybe a session. "Before" stops the request before anything is written.
</details>
