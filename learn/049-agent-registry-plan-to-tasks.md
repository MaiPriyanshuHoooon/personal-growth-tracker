# 049 One agent registry, many agents; approved plan → dated tasks

⭐ Key: **Each agent is one `AgentDefinition` row (prompt, tool allowlist, model) in `REGISTRY`, and the same runner serves them all. The guitar coach can only call `propose_plan`. When you approve a plan, the API finds or creates your "Guitar" track and adds one task per day, starting tomorrow (IST).**

## What it is
- **Registry**: `REGISTRY["guitar_coach"] = AgentDefinition(id, system_prompt, tools=("propose_plan",), model)`. Adding an agent means adding data, not a new service.
- **Per-agent allowlist**: the runner only gives the model the tools in `agent.tools`. If the model calls any other tool, the runner refuses it (`refused_tools`) ([037](037-tool-allowlist-and-proposals.md)).
- **Plan → tasks**: the approved `{ weeks: [{ days: [{ offset 0–27, title, minutes }] }] }` becomes `createTask(..., plannedDate: tomorrowIST + offset)` on the Guitar track.

## Why we use it here
- One runner, cap, gateway and `agent_runs` log for every agent. M6 adds agents by adding rows ([042](042-stateless-services.md), [044](044-daily-usage-caps-in-db.md)).
- Least privilege: the coach has no read tools and no way to write directly. Its only output is a proposal that you approve ([043](043-proposals-approve-reject.md)).
- The TS side has its own allowlist: `/coach/:agent` accepts only `guitar_coach` (`interviewer` → 404), and `propose_plan` payloads are checked with `GuitarPlanPayload`. Invalid ones are counted in `dropped`.
- Find-or-create means approving a second plan adds to the same track instead of creating "Guitar" twice. The lookup goes through `tracks.listTracks(userId)`, so another user's Guitar track is never used ([027](027-tenant-isolation-userid-scoping.md)).

## Diagram
```mermaid
flowchart LR
  R[REGISTRY] --> I[interviewer<br/>get_week_topics, propose_cards, propose_scorecard]
  R --> G[guitar_coach<br/>propose_plan]
  G --> RUN[runner: only allowlisted tools] --> P[proposal kind=plan, pending]
  P -->|approve| D[decide: pending → approved]
  D --> F{Guitar track exists?}
  F -->|no| C[createTrack Guitar, skill, ember]
  F -->|yes| T
  C --> T[createTask per day<br/>tomorrow IST + offset]
```
Lasting picture: [`diagrams/049-agent-registry-plan-to-tasks.excalidraw`](diagrams/049-agent-registry-plan-to-tasks.excalidraw).

## Where it lives in this repo
- [`apps/agents/agents_svc/registry.py`](../apps/agents/agents_svc/registry.py): `AgentDefinition`, `GUITAR_COACH_PROMPT`, `REGISTRY`.
- [`apps/agents/agents_svc/runner.py`](../apps/agents/agents_svc/runner.py): allowlist filter and `refused_tools`.
- [`apps/api/src/modules/interview/repo.ts`](../apps/api/src/modules/interview/repo.ts): `takeCoachTurn` (last 30 messages, `validPlans`), `applyPlan`, `decide`, `applyApproved`.
- [`apps/api/src/coach-routes.test.ts`](../apps/api/src/coach-routes.test.ts): "approving a plan", "reuses an existing Guitar track", "ignores another user's Guitar track".

## Gotcha
- The track is matched by name. If you rename "Guitar", the next approval creates a new track.
- `applyPlan` runs after `decide` has claimed the proposal, and it creates the tasks one at a time, outside that claim. If it fails halfway, the proposal stays `approved` with only some of its tasks written.

## Self-quiz
1. The coach's model emits a `propose_cards` call. What happens?
2. Why start the plan tomorrow instead of today?

<details><summary>Answers</summary>

1. The runner refuses it because `propose_cards` is not in `guitar_coach.tools`. It returns a "not allowed" tool error and adds the call to `refused_tools`. No proposal is stored.
2. Today is already underway, and its tasks may already be planned or done. Starting tomorrow gives a clean day 0, so offsets 0–27 map onto four full weeks.
</details>
