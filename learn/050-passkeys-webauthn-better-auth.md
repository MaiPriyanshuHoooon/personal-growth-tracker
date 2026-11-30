# 050 Passkeys with Better Auth: rpID, challenge, two ceremonies

⭐ Key: **The authenticator signs a one-time server challenge, and the browser binds the signature to the real origin and `rpID`. A look-alike domain gets nothing it can use, so passkeys can't be phished.**

Background: [012 Passkeys / WebAuthn](012-passkeys-webauthn.md). This file covers how we built it.

## What it is
- **rpID** (relying party ID) is the domain the key belongs to. We use the hostname of `BETTER_AUTH_URL` (`mypersonalgrowth.vercel.app` in prod, `localhost` in tests). **challenge** is a random one-time value from the server that stops replays.
- **Register** (`navigator.credentials.create`): you must already be signed in. The device makes a key pair, and the server saves the public key, credential id and counter in the `passkey` table.
- **Authenticate** (`navigator.credentials.get`): works while signed out. The device signs the challenge, the server checks it with the public key, the origin and the rpID, then sets the session cookie.

## Why we use it here
- No shared secret: nothing to type into a fake page, and a DB leak gives away only public keys.
- Better Auth's `passkey()` plugin does the WebAuthn checks and adds `/auth/passkey/*` routes. We only configure it and add UI.
- Password + TOTP stays as the fallback for a lost device.

## Diagram
```mermaid
sequenceDiagram
  participant U as PasskeysCard / SignIn
  participant C as passkeyClient (web)
  participant A as Better Auth passkey() (api)
  participant D as Authenticator
  Note over U,A: Register (needs a session)
  U->>C: addPasskey()
  C->>A: generate-register-options
  A-->>C: rp.id, challenge, user
  C->>D: credentials.create
  D-->>C: public key + attestation
  C->>A: verify-registration
  A->>A: check challenge, origin, rpID, then save row
  Note over U,A: Authenticate (signed out)
  U->>C: signInWithPasskey()
  C->>A: generate-authenticate-options
  A-->>C: challenge
  C->>D: credentials.get
  D-->>C: signature over challenge + origin
  C->>A: verify-authentication
  A-->>U: session cookie
```
Lasting picture: [diagrams/050-passkeys-webauthn-better-auth.excalidraw](diagrams/050-passkeys-webauthn-better-auth.excalidraw)

## Where it lives in this repo
- Server plugin: [apps/api/src/app.ts](../apps/api/src/app.ts) has `passkey({ rpID: new URL(baseURL).hostname, rpName: "Growth", origin: baseURL })`
- Table: [apps/api/drizzle/0007_m1_leftovers.sql](../apps/api/drizzle/0007_m1_leftovers.sql) (`passkey`, FK to users, cascade)
- Web wrapper: [apps/web/src/lib/passkey.ts](../apps/web/src/lib/passkey.ts), UI [PasskeysCard.tsx](../apps/web/src/components/PasskeysCard.tsx)
- Tests: [apps/api/src/auth.test.ts](../apps/api/src/auth.test.ts) (`auth: passkeys`). They check the options shape and user scoping. The full ceremony isn't tested because tests have no authenticator.

## Gotcha
- Passkeys are bound to `rpID`. If the prod domain changes, every saved passkey stops working, and passkeys made on `localhost` never work in prod.
- Hide the UI when `window.PublicKeyCredential` is missing (`passkeysSupported()`). Don't show a button that can only fail.

## Self-quiz
1. Why can a phishing site on `mypersonalgrowth-login.com` not reuse your passkey?
2. Why does `generate-register-options` return 401 signed out but `generate-authenticate-options` does not?

<details><summary>Answers</summary>

1. The browser only offers credentials for a matching rpID and puts the real origin into the signed data. The server rejects any other origin.
2. Registering adds a key to an existing account, so it needs a session. Authenticating is how you get a session.
</details>
