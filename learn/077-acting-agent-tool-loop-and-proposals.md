# 077 · An agent that acts: tool loop + proposals (free, no ADK)

**One line:** the model never edits your data. It calls a *tool* that returns a proposal; you tap Approve; the API applies it with normal, user-scoped code.

## Why not Google ADK?
- ADK is free and open source, but it is a framework *around* the same Gemini calls. On Vercel Hobby it adds cold-start weight and its own session/state store we don't need.
- Our `apps/agents` already has the part that matters: a bounded tool loop (`runner.py`, max 5 model calls) on the **Gemini free tier** through `google-genai`. Cost: ₹0 within the free quota; the daily caps (`AI_DAILY_REQUESTS`, `AI_DAILY_TOKENS`) stop runaway use.
- Swapping in ADK later only changes `run_turn`; tools, proposals and the API stay.

## The loop
```mermaid
sequenceDiagram
  participant U as You (Chat)
  participant A as API (Hono)
  participant S as agents svc
  participant G as Gemini (free tier)
  U->>A: "Rename phase 2 to DSA, add a graphs week"
  A->>A: build <context> (roadmap, tasks, trackers) if "Use my data" is on
  A->>S: /internal/agents/chat/stream
  S->>G: prompt + tool specs
  G-->>S: call propose_roadmap_changes(ops)
  S-->>G: {"kind":"proposal"} (nothing written)
  G-->>S: "Approve it below."
  S-->>A: text + proposals
  A->>A: validate with Zod, store pending proposals
  A-->>U: reply + proposal card
  U->>A: POST /proposals/:id/approve
  A->>A: canApplyRoadmapOps → applyRoadmapOps (scoped by userId)
```

## Ops, not free-form edits
`RoadmapOp` is a discriminated union (`packages/contracts`): `rename_plan`, `set_start_date`, `update_phase`, `add_phase`, `delete_phase`, `add_week`, `update_week`, `delete_week`.
- The model sees phase/week numbers in `<context>` and refers to the roadmap **as it is now**.
- The API applies updates and adds in order, then deletes **highest number first** (weeks, then phases), so earlier deletes never shift the numbers later ops point at.
- Before applying, `canApplyRoadmapOps` checks every number still exists; if not → 404, the proposal stays pending, and the chat says "That change no longer fits".

## Safety you get for free
- Prompt injection can at most create a *proposal* you see in plain words ("Delete week 9 and its tasks").
- The tool allowlist is per agent; unknown tools are refused (`refused_tools`).
- Every write still goes through the same service methods as the Customize page.
