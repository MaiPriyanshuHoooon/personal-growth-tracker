# 044 Daily usage caps counted in the database

⭐ Key: **Before every model call the TS API counts today's `agent_runs` rows for the user (IST day) and refuses with 429 once 40 requests or 200 000 tokens are used. Failed runs are recorded too. The counter lives in Postgres because serverless memory doesn't last.**

## What it is
- **Ledger, not counter**: each turn inserts one `agent_runs` row (`tokens_in`, `tokens_out`, `model`, `status ok|error`). Usage = rows where `created_at` falls in today's IST window.
- **Check before calling**: `assertUnderCaps` loads today's runs, then the pure `checkCaps` decides. Over the cap → `AgentsCapError` → 429 "Daily AI limit reached", and the agents service is never called.
- **IST day window**: `istDayBounds(now)` gives `[18:30Z yesterday, 18:30Z today)` ([033](033-time-zones-ist-date-from-utc.md)). Limits come from `AI_DAILY_REQUESTS` / `AI_DAILY_TOKENS`, defaulting to 40 / 200000.

## Why we use it here
- ₹0 budget: the Gemini free tier is the hard ceiling. The cap is what stops one runaway loop from spending the day's quota.
- In-memory caps fail on Vercel. Each cold start begins at 0, and parallel instances each keep their own count, so the real limit becomes N × cap, and it resets whenever the function is recycled ([042](042-stateless-services.md)).
- Error runs count toward the request cap (with 0 tokens). Otherwise a flaky upstream could be retried forever for free.
- `checkCaps` is pure (rows in, decision out), so the rule is table-tested without a DB.

## Diagram
```mermaid
flowchart LR
  R[POST /interviews/:id/turn] --> Q[SELECT agent_runs<br/>user_id, IST day]
  Q --> C{checkCaps}
  C -- over --> X[429, agents not called]
  C -- ok --> G[call agents]
  G -- ok --> OK[INSERT run status ok<br/>+ tokens]
  G -- throws --> ER[INSERT run status error<br/>0 tokens, rethrow]
```

## Where it lives in this repo
- [`apps/api/src/modules/interview/domain/caps.ts`](../apps/api/src/modules/interview/domain/caps.ts): `checkCaps`, `istDayBounds`, `limitsFromEnv`.
- [`apps/api/src/modules/interview/repo.ts`](../apps/api/src/modules/interview/repo.ts): `assertUnderCaps`, `runAgent` (error run), `recordTurn` (ok run in the same transaction as the messages).
- Tests: [`caps.test.ts`](../apps/api/src/modules/interview/domain/caps.test.ts) and the "daily AI caps" block in [`interview-routes.test.ts`](../apps/api/src/interview-routes.test.ts) ("resets at IST midnight", "counts only the caller's runs", "a failed run counts toward the request cap").

## Gotcha
- Check-then-call is not atomic. Two turns sent at the same moment can both pass at 39/40 and end on 41. That's fine for a soft quota guard; a hard limit would need a reserved row or an advisory lock.
- The token cap checks usage *before* the call, so the last allowed call can overshoot by one turn's tokens.

## Self-quiz
1. Why does a failed agents call still insert an `agent_runs` row?
2. The user's 40th request lands at 23:50 IST. When can they call again?

<details><summary>Answers</summary>

1. So failures use up the request cap. Without that, a broken or slow upstream could be hammered for free, and every retry still costs Gemini quota.
2. At 00:00 IST (18:30Z), when `istDayBounds` moves to a window with no runs in it.
</details>
