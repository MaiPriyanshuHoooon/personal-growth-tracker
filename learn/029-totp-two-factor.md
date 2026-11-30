# 029 TOTP two-factor sign-in

⭐ Key: **TOTP = `HMAC(sharedSecret, floor(now / 30 s))` cut to 6 digits. With 2FA on, a correct password returns `{ twoFactorRedirect: true }` and *no session*. The session cookie is issued only after `/two-factor/verify-totp` gets a valid code. The DB rate limiter turns brute force into 429s.**

## What it is
- **Shared secret**: on enable, the server makes a random secret, stores it in `two_factor.secret`, and hands it to the authenticator app once as a `totpURI` (`otpauth://totp/...`, shown as a QR code). From then on, both sides hold the same secret.
- **The code**: counter = Unix time / 30 (RFC 6238). code = HMAC-SHA1(secret, counter), dynamically truncated to 6 digits. No network is needed. Both sides compute the same number from the clock, and the server usually also accepts the window either side to allow for clock drift.
- **Rate limiting**: Better Auth counts requests per IP + path in the `rate_limit` table (`key`, `count`, `lastRequest`). Over the limit, it returns **429**. Storage is `"database"` because serverless functions have no shared memory between invocations.

## Why we use it here
- A leaked password alone is no longer enough. The attacker also needs the phone.
- 6 digits = 1,000,000 options. Without a limit, a script could try them all within one 30 s window. The rate limit and `two_factor.failedVerificationCount` / `lockedUntil` stop that.
- ₹0: TOTP needs no SMS provider. Any free authenticator app works.

## Diagram
```mermaid
sequenceDiagram
  participant U as SignInPage
  participant A as /api/auth
  participant DB as Postgres
  U->>A: POST /sign-in/email {email, password}
  A->>DB: rate_limit check (429 if over)
  A->>DB: verify password
  A-->>U: 200 {twoFactorRedirect: true}, short-lived 2FA cookie, NO session
  Note over U: api.ts maps to {status:"totp"}, mode = "code"
  U->>A: POST /two-factor/verify-totp {code}
  A->>DB: HMAC(two_factor.secret, now/30) == code?
  alt wrong
    A-->>U: 401 "That code didn't work."
  else right
    A->>DB: INSERT session
    A-->>U: 200 + Set-Cookie session_token
    Note over U: onSignedIn() -> AuthGate refresh
  end
```

## Where it lives in this repo
- [`apps/api/src/app.ts`](../apps/api/src/app.ts): `plugins: [twoFactor()]`, `rateLimit: { enabled: true, storage: "database" }`
- [`apps/api/src/db/schema.ts`](../apps/api/src/db/schema.ts): `two_factor` (`secret`, `backupCodes`, `failedVerificationCount`, `lockedUntil`), `rate_limit`, `users.twoFactorEnabled`
- [`apps/api/src/auth.test.ts`](../apps/api/src/auth.test.ts): `describe("auth: TOTP two-factor")` makes real codes with `otpauth` from the `totpURI`; checks that a wrong code gives 401 and no access, and that a right code sets the cookie. The rate-limit test checks that 10 bad sign-ins give 429, and every attempt after the first 429 is also 429.
- [`apps/web/src/lib/api.ts`](../apps/web/src/lib/api.ts): `authCall` maps `twoFactorRedirect` → `"totp"` and 429 → "Too many attempts"
- [`apps/web/src/components/SignInPage.tsx`](../apps/web/src/components/SignInPage.tsx): `Mode = "in" | "up" | "code"`, `/^\d{6}$/` check before sending, `autoComplete="one-time-code"`
- Related: [028 Session cookies](028-session-cookies-better-auth.md)

## Gotcha
- The rate limiter keys on the client IP from `x-forwarded-for`, which the client can set unless the proxy overwrites it. Vercel's behaviour still needs checking (`docs/tech-debt.md`).
- The secret is symmetric: anyone with a DB dump can generate codes. Treat `two_factor.secret` and `backupCodes` like passwords (never log them, never send them to the client after setup).

## Self-quiz
1. Why does the first `POST /sign-in/email` for a 2FA user return 200 while `GET /tracks` right after still returns 401?
2. The phone has no signal. How does the authenticator still produce the right code?

<details><summary>Answers</summary>

1. 200 only means the password was right. The response carries `twoFactorRedirect: true` and no `session_token` cookie. The session row is created only after `verify-totp` succeeds.
2. The code depends only on the shared secret and the current 30 s time step, and both are already on the phone. The server does the same HMAC on its own and compares the results.
</details>
