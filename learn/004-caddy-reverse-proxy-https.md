# 004 Caddy, reverse proxy, HTTPS

> **Background only (30 Nov 2026):** we moved to Vercel + Neon, so this isn't used in the app now. The concept is still worth knowing.

⭐ Key: **Caddy is the single front door: it gets free TLS certs on its own, adds security headers, and forwards requests to private services.**

## What it is
- **Reverse proxy**: a server that receives client requests and passes them to backend services the client never sees directly.
- **Automatic HTTPS**: Caddy talks ACME to Let's Encrypt, proves it controls the domain (port 80/443 challenge), stores and renews certs.
- **Headers**: one place to set CSP, HSTS and friends for every response.

## Why we use it here
- ₹0 TLS with no certbot cron jobs. HTTPS is required for passkeys, service workers and push.
- Hides `api`, `agents` and `db` behind one public port.
- Serves the built PWA as static files and routes `/api/*` to Hono.

## Diagram
```mermaid
sequenceDiagram
  participant B as Browser
  participant C as Caddy (443)
  participant LE as Let's Encrypt
  participant A as api (3000)
  C->>LE: first start: ACME order for name.duckdns.org
  LE->>C: challenge on :80 / :443
  C->>LE: answer → cert issued (auto-renew)
  B->>C: GET /api/today (TLS)
  C->>A: GET /api/today (plain HTTP, private net)
  A->>C: 200 JSON
  C->>B: 200 + security headers
```
- Excalidraw: [diagrams/004-caddy-reverse-proxy-https.excalidraw](diagrams/004-caddy-reverse-proxy-https.excalidraw)

## Minimal Caddyfile shape
```
{$DOMAIN} {
  encode zstd gzip
  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
    Content-Security-Policy "default-src 'self'; script-src 'self' 'sha256-...'; frame-ancestors 'none'"
    X-Content-Type-Options nosniff
    Referrer-Policy strict-origin-when-cross-origin
    Permissions-Policy "camera=(), geolocation=()"
    -Server
  }
  handle /api/* { reverse_proxy api:3000 }
  handle { root * /srv/web; try_files {path} /index.html; file_server }
}
```

## Where it lives in this repo
- `infra/Caddyfile` (planned)
- Header test in CI against a running container (planned)

## Gotcha
- Cert issue fails if ports 80/443 are closed in the Oracle security list or the VM firewall, or DNS does not yet point at the VM.
- Too many failed attempts hit Let's Encrypt rate limits; test with the staging CA first.

## Self-quiz
1. Why must DNS be correct before Caddy can get a cert?
2. What does `try_files {path} /index.html` do for a SPA?

<details><summary>Answers</summary>

1. Let's Encrypt connects to the domain to check the challenge; if the name points elsewhere, the check fails.
2. Unknown paths fall back to `index.html`, so client-side routes like `/today` load on refresh.
</details>
