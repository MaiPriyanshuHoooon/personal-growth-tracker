# 028 Session cookies with Better Auth

⭐ Key: **Sign-in sets an opaque, signed `session_token` cookie (`HttpOnly; SameSite=Lax; Secure` on https). That token points at a row in the `session` table. `requireUser` looks the row up on every request, so sign-out or a deleted row stops the session right away. With a JWT it would keep working until it expires.**

## What it is
- **Session cookie vs JWT**: our cookie holds a random token, and the truth (user, expiry) lives in Postgres. A JWT carries the claims itself and is checked by signature only, so you can't revoke it without building a denylist, which puts you back to a DB lookup.
- **Cookie flags**: `HttpOnly` means JS (including an XSS payload) can't read it. `SameSite=Lax` means cross-site POSTs don't carry it, which is a CSRF defence. `Secure` means https only. Better Auth adds `Secure` only when `baseURL` is https, which is why localhost dev still works.
- **Password hashing**: `account.password` stores a salted, slow hash, never the password itself. Better Auth defaults to **scrypt** (memory-hard). **Argon2id** is the OWASP first choice, and switching is logged in `docs/tech-debt.md`.

## Why we use it here
- Web and API share one origin (`/api` on the same Vercel domain), so a cookie just works. No token storage in `localStorage` (readable by XSS) and no `Authorization` header plumbing in the client.
- Revocation is instant: the test reuses a cookie after sign-out ("stolen cookie") and gets 401.
- Better Auth is a library inside our Hono function, not a paid SaaS (₹0). Its tables (`session`, `account`, `verification`, `two_factor`, `rate_limit`) are plain Drizzle tables in our Neon DB.

## Diagram
```mermaid
sequenceDiagram
  participant B as Browser
  participant H as Hono /api
  participant BA as Better Auth
  participant DB as Postgres
  B->>H: POST /auth/sign-in/email {email, password}
  H->>BA: auth.handler(req)
  BA->>DB: account.password -> scrypt verify
  BA->>DB: INSERT session (token, userId, expiresAt)
  BA-->>B: Set-Cookie: session_token=signed; HttpOnly; SameSite=Lax; Secure
  B->>H: GET /tracks (cookie sent automatically)
  H->>BA: requireUser -> auth.api.getSession(headers)
  BA->>DB: SELECT session WHERE token = ...
  alt no row / expired
    H-->>B: 401 problem+json
  else row found
    H->>H: c.set("userId", session.user.id)
    H-->>B: 200 tracks scoped by userId
  end
```

## Where it lives in this repo
- [`apps/api/src/app.ts`](../apps/api/src/app.ts): `betterAuth({ drizzleAdapter, emailAndPassword, rateLimit, plugins: [twoFactor()] })`, `/auth/*` mounted with `auth.handler`, `requireUser` middleware on `/tracks` and `/tracks/*`
- [`apps/api/src/db/schema.ts`](../apps/api/src/db/schema.ts): `session` (unique `token`, `expiresAt`, `userId` cascade), `account.password`
- [`apps/api/src/auth.test.ts`](../apps/api/src/auth.test.ts): `it.each` over http/https/`/api` baseURL checks `HttpOnly`, `SameSite=Lax`, `Secure`; sign-out test reuses the old cookie and expects 401
- [`apps/web/src/lib/api.ts`](../apps/web/src/lib/api.ts): every `fetch` uses `credentials: "include"`
- [`docs/tech-debt.md`](../docs/tech-debt.md): scrypt → Argon2id
- Related: [027 Tenant isolation](027-tenant-isolation-userid-scoping.md) (where `userId` goes next), [012 Passkeys](012-passkeys-webauthn.md)

## Gotcha
- `userId` comes only from `c.get("userId")`, which `requireUser` sets. A route that forgets `api.use(path, requireUser)` gets `undefined` for `userId`, not a 401. Both `/tracks` and `/tracks/*` need it, because Hono's `/tracks/*` doesn't match bare `/tracks`.
- `SameSite=Lax` still sends the cookie on top-level GET navigations from other sites. GETs must never change data.

## Self-quiz
1. Alice signs out on her laptop, but an attacker copied her cookie earlier. Why does the copy stop working, and why wouldn't it with a plain JWT?
2. Why can't an XSS bug in the web app just read the session token and send it away?

<details><summary>Answers</summary>

1. Sign-out deletes the `session` row, and `getSession` looks the token up in the DB on every request, so nothing matches and the response is 401. A JWT is checked by signature only, so it stays valid until `exp` unless you add a denylist.
2. The cookie is `HttpOnly`, so `document.cookie` can't see it. XSS can still send requests from the victim's tab, which is why CSP and output escaping still matter.
</details>
