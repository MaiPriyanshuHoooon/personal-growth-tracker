# 006 Oracle Always Free VM

⭐ Key: **A VM is a rented slice of a real server that you run like your own Linux box; Oracle gives an ARM one free forever, but reclaims it if it sits idle.**

## What it is
- **VM / VPS**: virtual machine with its own OS, CPU, RAM, disk and public IP. You install and patch everything.
- **Always Free Ampere A1**: up to 4 ARM cores and 24 GB RAM in total, plus around 200 GB block storage, at no cost.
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
