# 003 Docker and Compose

> **Background only (30 Nov 2026):** we moved to Vercel + Neon, so this isn't used in the app now. The concept is still worth knowing.

⭐ Key: **An image is a frozen, portable filesystem plus start command; Compose starts all the app's containers together from one file.**

## What it is
- **Image**: layers built from a `Dockerfile` (base OS, deps, your build). **Container**: a running, isolated instance of an image.
- **Registry** (GHCR here) stores images; the server pulls the exact image CI built and tested.
- **Compose**: a YAML file listing services, networks, volumes and env; `docker compose up -d` runs them all.

## Why we use it here
- "Works on CI" equals "works on the VM": same image, same deps.
- Deploy is `docker compose pull && docker compose up -d` over SSH from GitHub Actions.
- Locally no Docker is needed: dev uses PGlite (Postgres in WASM).

## Diagram
```mermaid
flowchart LR
  DF[Dockerfile] -->|CI build linux/arm64| IMG[image]
  IMG -->|sign + push| GHCR[(GHCR)]
  GHCR -->|compose pull| VM[Oracle VM]
  subgraph VM_compose[compose.yml on the VM]
    CADDY[caddy :80/:443] --> API[api]
    CADDY --> WEB[static web]
    API --> DB[(postgres + pgvector<br/>volume)]
    WORKER[worker] --> DB
    API --> AG[agents]
  end
```

## Minimal shape
```yaml
services:
  caddy:  { image: caddy:2, ports: ["80:80", "443:443"], volumes: [caddy_data:/data] }
  api:    { image: ghcr.io/<owner>/pgt-api:<sha>, env_file: .env, read_only: true, user: "1000" }
  worker: { image: ghcr.io/<owner>/pgt-api:<sha>, command: ["node", "dist/worker.js"] }
  agents: { image: ghcr.io/<owner>/pgt-agents:<sha> }
  db:     { image: pgvector/pgvector:pg17, volumes: [pgdata:/var/lib/postgresql/data] }
volumes: { caddy_data: {}, pgdata: {} }
```
- Only Caddy publishes ports. Services reach each other by name (`api:3000`) on the Compose network.

## Where it lives in this repo
- `infra/compose.yml`, `infra/deploy.sh` (planned)
- `apps/api/Dockerfile`, `apps/agents/Dockerfile` (planned)

## Gotcha
- The VM is ARM (Ampere). An image built only for amd64 will not start; build `linux/arm64`.
- Container filesystem is throwaway: data must live in a named volume, or it is gone on recreate.

## Self-quiz
1. Image vs container in one line each?
2. Why do `api` and `db` not publish ports?

<details><summary>Answers</summary>

1. Image: the built, read-only template. Container: a running instance of it.
2. Only Caddy should face the internet; others talk on the private Compose network.
</details>
