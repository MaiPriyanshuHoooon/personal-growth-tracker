# 043 Proposals: the agent proposes, the user approves

⭐ Key: **An agent never writes cards or scorecards. It returns a proposal, stored as `pending`; only the user's Approve turns it into real data, and a conditional `UPDATE … WHERE status = 'pending'` makes deciding happen exactly once, even with a double tap or two tabs.**

## What it is
- **Proposal row**: `proposals(kind cards|scorecard|plan, payload jsonb, status pending|approved|rejected, decided_at)`, scoped by `user_id`, linked to the source mock session.
- **One-way state machine**: `pending → approved` or `pending → rejected`. Deciding a second time returns 409 because a decided row never goes back.
- **Claim with a conditional UPDATE**: `UPDATE proposals SET status=$s, decided_at=now WHERE id=$id AND user_id=$u AND status='pending' RETURNING *`. Zero rows back means someone already decided it, so we throw `InterviewConflictError` and return 409.

## Why we use it here
- Hard rule: agents propose, the user approves any write to plans and any delete. An LLM can be prompt-injected; a pending row costs nothing until a human says yes.
- The payload is Zod-validated (`CardsProposalPayload`, `ScorecardProposalPayload`) before it is stored. Invalid ones are dropped and counted in `dropped`.
- Race safety without locks: Postgres re-checks `status='pending'` on the row it locks, so of two concurrent approves only one gets a row from `RETURNING`. No `SELECT … FOR UPDATE` and no transaction needed.

## Diagram
```mermaid
sequenceDiagram
  participant U as User (tab A + tab B)
  participant A as TS API
  participant DB as Neon
  A->>DB: INSERT proposals (status pending)
  U->>A: POST /proposals/:id/approve (tab A)
  U->>A: POST /proposals/:id/approve (tab B)
  A->>DB: UPDATE … WHERE status='pending' RETURNING (A)
  DB-->>A: 1 row (claimed)
  A->>DB: UPDATE … WHERE status='pending' RETURNING (B)
  DB-->>A: 0 rows
  A->>DB: create cards (source mock) or complete session with scorecard
  A-->>U: 200 to A, 409 Conflict to B
```
Lasting picture: [`diagrams/043-proposals-approve-reject.excalidraw`](diagrams/043-proposals-approve-reject.excalidraw).

## Where it lives in this repo
- [`apps/api/src/modules/interview/repo.ts`](../apps/api/src/modules/interview/repo.ts): `validProposals`, `decide` (the conditional UPDATE), `applyApproved`.
- [`apps/api/src/app.ts`](../apps/api/src/app.ts): `/proposals` routes; `InterviewConflictError` → 409 in `onError`.
- Tests: [`apps/api/src/interview-routes.test.ts`](../apps/api/src/interview-routes.test.ts) "proposals from the agent", "deciding proposals", "writes nothing to cards before approval".
- Agent side of the same idea: [037](037-tool-allowlist-and-proposals.md).

## Gotcha
- The first `SELECT` only tells 404 (not yours or missing) apart from 409 (yours, already decided). The safety lives in the `WHERE status='pending'` of the UPDATE, not in the SELECT.
- Claim and apply are two steps, not one transaction. If `createCards` fails after the claim, the proposal reads `approved` with no cards. Wrap both in one transaction if that ever matters.

## Self-quiz
1. Why not `SELECT status`, check it in TS, then `UPDATE`?
2. Rejecting a scorecard proposal: what happens to the session?

<details><summary>Answers</summary>

1. Two requests can both read `pending` before either writes, and then both apply (duplicate cards). The conditional UPDATE puts the check and the write into one atomic statement.
2. Nothing. It stays `active`; only an approved scorecard completes the session and stores the scorecard.
</details>
