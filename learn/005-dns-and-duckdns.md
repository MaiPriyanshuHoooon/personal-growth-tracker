# 005 DNS and DuckDNS

> **Background only (30 Nov 2026):** we moved to Vercel + Neon, so this isn't used in the app now. The concept is still worth knowing.

⭐ Key: **DNS turns a name into an IP; DuckDNS gives a free `name.duckdns.org` that points at the VM.**

## What it is
- **DNS**: a distributed lookup. Browser asks a resolver, which walks root → `.org` → `duckdns.org` servers to get the answer.
- **A record**: name → IPv4. **TTL**: how long resolvers may cache the answer.
- **DuckDNS**: free dynamic DNS. You own a subdomain and update its A record with a token over HTTPS.

## Why we use it here
- Budget ₹0: no domain purchase.
- HTTPS certs and passkeys need a stable name, not a bare IP.

## Diagram
```mermaid
sequenceDiagram
  participant P as Phone
  participant R as Resolver (ISP / 1.1.1.1)
  participant D as DuckDNS name servers
  participant V as Oracle VM
  P->>R: who is name.duckdns.org?
  R->>D: (after root, .org) A record?
  D->>R: 140.x.x.x, TTL 60
  R->>P: 140.x.x.x (cached for TTL)
  P->>V: HTTPS to 140.x.x.x, SNI name.duckdns.org
```

## How the record is set
- One-time: sign in at duckdns.org, create the subdomain, copy the token into the server `.env` (never the repo).
- If the VM's public IP changes, a small cron job calls the DuckDNS update URL with the token.
- Check: `dig +short name.duckdns.org` should print the VM IP.

## Where it lives in this repo
- `DOMAIN` and `DUCKDNS_TOKEN` in the server `.env`; template in `.env.example` (planned)
- Optional IP update job in `infra/` (planned)

## Gotcha
- Pick the name once: passkeys are bound to it (see 012). Renaming breaks every saved passkey.
- The token is a secret; it sits in the update URL, so keep that URL out of logs and the repo.

## Self-quiz
1. What does a low TTL buy you, and what does it cost?
2. Why can't we use the raw IP for the app?

<details><summary>Answers</summary>

1. Faster switch when the IP changes; more lookups hitting DNS servers.
2. Let's Encrypt issues for names, and passkeys need a domain as the RP ID.
</details>
