# 030 AuthGate pattern

⭐ Key: **`AuthGate` wraps the app and is a three-state switch: `loading` (skeleton), `out` (SignInPage), `in` (children). It decides from `GET /api/auth/get-session`. It is a UX convenience, not security: every API route still checks the cookie itself with `requireUser`.**

## What it is
- **One gate at the root**: instead of each page checking "am I signed in?", one component asks the server once and renders the app or the sign-in page.
- **Three states, not two**: `loading` exists so the sign-in form doesn't flash for a signed-in user (and the app doesn't flash for a signed-out one) while the request is in flight.
- **Fail closed**: a network error or 401 on `get-session` goes to `out`, never `in`.

## Why we use it here
- The web app is view only (project rule). It can't read the `HttpOnly` cookie anyway ([028](028-session-cookies-better-auth.md)), so it asks the server.
- `SignInPage` gets `onSignedIn={refresh}`: after a password or TOTP success, the gate checks the session again instead of trusting the form's result.
- The server stays the authority. Someone who edits React state in devtools to `"in"` sees an empty shell, and every `/tracks` call returns 401.

## Diagram
```mermaid
stateDiagram-v2
  [*] --> Loading: mount, getSession()
  Loading --> SignedIn: session object
  Loading --> SignedOut: null, 401 or network error
  SignedOut --> SignedIn: onSignedIn() refresh finds session
  SignedOut --> SignedOut: SignInPage modes in, up, code
  note right of SignedIn
    UI only. Every API call still
    goes through requireUser -> 401
  end note
```

## Where it lives in this repo
- [`apps/web/src/components/AuthGate.tsx`](../apps/web/src/components/AuthGate.tsx): `type State = "loading" | "out" | "in"`, `refresh` via `useCallback`, skeleton with `role="status"`
- [`apps/web/src/components/AuthGate.test.tsx`](../apps/web/src/components/AuthGate.test.tsx): loading skeleton test; `it.each` over no session / expired (401) / active; sign-in then shows the app
- [`apps/web/src/lib/api.ts`](../apps/web/src/lib/api.ts): `getSession` returns `null` when the response is not OK
- [`apps/api/src/app.ts`](../apps/api/src/app.ts): `requireUser`, the real enforcement

## Gotcha
- The gate only runs on mount and after sign-in. If the session expires mid-use, the gate still says `in` and API calls start returning 401. Handle 401 from `ApiError` by sending the user back to sign-in, and don't assume the gate's state is still current.
- `refresh` doesn't set `loading` again, so a slow second check keeps the sign-in page up until it resolves. That's fine, because it never shows the app early.

## Self-quiz
1. A user flips the gate's state to `"in"` in React devtools without a cookie. What do they get?
2. Why have a `loading` state instead of starting as `"out"`?

<details><summary>Answers</summary>

1. The app shell renders, but every data call (`/api/tracks`) hits `requireUser`, finds no session and returns 401. There's no data to see.
2. Starting as `"out"` would flash the sign-in form for every signed-in user on each load before the session reply arrives. `loading` shows a neutral skeleton until the server answers.
</details>
