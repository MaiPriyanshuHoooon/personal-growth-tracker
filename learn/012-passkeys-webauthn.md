# 012 Passkeys and WebAuthn

⭐ Key: **A passkey is a key pair: the private key never leaves your device, the server stores only the public key, and it only works on the domain it was made for.**

## What it is
- **Register**: device creates a key pair for this site; server saves the public key and credential id.
- **Sign in**: server sends a random challenge; device signs it with the private key after Face ID / fingerprint; server verifies with the public key.
- **WebAuthn**: the browser API (`navigator.credentials.create/get`) that does this; passkeys sync via iCloud Keychain or Google Password Manager.

## Why we use it here
- Nothing to phish or leak: a database dump has only public keys.
- Fast sign-in on the phone. Better Auth handles the protocol.
- Fallback: email + password (Argon2id) + TOTP.

## Diagram
```mermaid
sequenceDiagram
  participant D as Device (authenticator)
  participant B as Browser
  participant S as Server (RP ID name.duckdns.org)
  B->>S: start sign-in
  S-->>B: challenge (random, one-time)
  B->>D: get assertion for RP ID
  D->>D: Face ID → sign(challenge, private key)
  D-->>B: signature + credential id
  B->>S: signature (browser adds origin)
  S->>S: verify with stored public key, origin, RP ID
  S-->>B: session cookie
```

## RP ID gotcha
- The **RP ID** is the domain the passkey is bound to, e.g. `name.duckdns.org`.
- `duckdns.org` is a public suffix, so the RP ID must be the full subdomain; it cannot be shared with other DuckDNS names.
- Change the domain later and every saved passkey stops working. Pick the DuckDNS name once (M1).
- Local dev uses `localhost` as its own RP ID; passkeys made there don't work in prod.

## Where it lives in this repo
- `apps/api/src/modules/identity/` with Better Auth config (planned)
- Table `passkeys` (Better Auth schema) (planned)

## Gotcha
- The browser stamps the real origin, so a phishing site on another domain can't get a valid signature. Never relax origin checks.
- Keep the password + TOTP path for when a device is lost.

## Self-quiz
1. What does the server store, and why is a leak of it harmless?
2. Why does renaming the domain break passkeys?

<details><summary>Answers</summary>

1. Public key + credential id. A public key can verify signatures but not create them.
2. Each passkey is bound to its RP ID; the browser won't use it for a different domain.
</details>
