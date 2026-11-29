# 006 Oracle Always Free VM

> **Background only (30 Nov 2026):** we moved to Vercel + Neon, so this isn't used in the app now. The concept is still worth knowing.

⭐ Key: **A VM is a rented slice of a real server that you run like your own Linux box; Oracle gives an ARM one free forever, but reclaims it if it sits idle.**

## What it is
- **VM / VPS**: virtual machine with its own OS, CPU, RAM, disk and public IP. You install and patch everything.
- **Always Free Ampere A1**: 2 OCPUs and 12 GB RAM in total (1,500 OCPU-hours and 9,000 GB-hours a month; cut from 4 and 24 in 2026), plus 200 GB of block storage, at no cost. Idle rule: under 20% CPU, network and memory (p95) over 7 days can get reclaimed.
- **SSH**: encrypted remote shell, signed in with a key pair (private key on the Mac, public key on the VM).

## Why we use it here
- ₹0 hosting that can run Postgres, API, worker, agents and Caddy together.
- Full control: Docker Compose, cron, backups, our own headers.

## Diagram
```mermaid
flowchart LR
  MAC[Mac<br/>~/.ssh/id_ed25519] -->|ssh ubuntu@VM| VM[Ampere A1 VM<br/>Ubuntu ARM]
  GHA[GitHub Actions<br/>deploy key in secrets] -->|ssh: compose pull && up -d| VM
  NET[Internet] -->|80/443 only| SL[VCN security list] --> FW[VM firewall] --> VM
  VM -->|nightly pg_dump| OS[(Object Storage 20 GB)]
```

## Idle reclaim gotcha
- Oracle may reclaim an Always Free VM that stays idle over 7 days (very low CPU, network and memory use).
- Our defence: nightly jobs and backups keep it busy, backups live off the box, and upgrading the account to Pay-As-You-Go keeps free limits and stops reclaim (still ₹0, card on file).
- ARM capacity in Mumbai/Hyderabad can be "out of capacity": retry later or try another availability domain.

## SSH basics
```bash
ssh-keygen -t ed25519 -C "pgt-vm"
ssh -i ~/.ssh/id_ed25519 ubuntu@<vm-ip>
```
- Disable password login; keys only. Deploy uses a separate key stored as a GitHub Actions secret.

## Where it lives in this repo
- `infra/deploy.sh`, `infra/backup.sh` (planned)
- Deploy job in the GitHub Actions workflow (planned)

## Gotcha
- Two firewalls: open 80/443 in the VCN security list and in the VM's own iptables, or the site is unreachable.
- You are the ops team: enable unattended security upgrades.

## Self-quiz
1. Which key goes on the VM, and which never leaves the Mac?
2. Two things that stop Oracle reclaiming the VM?

<details><summary>Answers</summary>

1. Public key on the VM (`authorized_keys`); private key stays on the Mac.
2. Real activity from nightly jobs, and upgrading to Pay-As-You-Go.
</details>
