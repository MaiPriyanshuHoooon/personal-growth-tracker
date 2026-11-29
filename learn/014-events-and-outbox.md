# 014 Domain events and the transactional outbox

⭐ Key: **Save the change and its event row in the same transaction; a worker publishes the event later, so a crash can never lose one without the other.**

## What it is
- **Domain event**: a past-tense fact, e.g. `TaskCompleted { taskId, userId, at }`. The producer doesn't know who listens.
- **Outbox**: an `outbox_events` table written inside the same DB transaction as the business change. A worker reads unsent rows and dispatches them.
- **Projection / read model**: a table built from events for fast reads (`daily_activity`, `streak_state`, `forecasts`).

## Why we use it here
- One tick must update the heatmap, streak, forecast and maybe a notification. Doing it inline makes the tick slow and fragile.
- Without the outbox: task saved, process crashes before publish → streak silently wrong.
- Modules stay decoupled: Activity emits, Insights and Streaks react.

## Diagram
```mermaid
sequenceDiagram
  participant S as Activity service
  participant DB as Postgres
  participant W as Worker (pg-boss)
  participant P as Projections
  S->>DB: BEGIN
  S->>DB: UPDATE tasks SET status='done'
  S->>DB: INSERT outbox_events(TaskCompleted)
  S->>DB: COMMIT (both or neither)
  W->>DB: poll unsent events
  W->>P: update daily_activity, streak_state
  W->>DB: mark event sent
```
- Excalidraw: [diagrams/014-events-and-outbox.excalidraw](diagrams/014-events-and-outbox.excalidraw)

## Events in this app (sample)
| Event | Producer | Consumers |
|---|---|---|
| `TaskCompleted` | Activity | Insights, Streaks, Planning |
| `DayMissed` | Planning (00:05 IST job) | Planning.reschedule, Notifications |
| `MockSessionCompleted` | Interview | Revision (cards), Insights |

## Where it lives in this repo
- `outbox_events` table and pg-boss worker in `apps/api` (planned)
- Projection tables `daily_activity`, `streak_state`, `forecasts` (planned)

## Gotcha
- Delivery is at-least-once: a handler may see the same event twice. Make handlers idempotent (dedupe by event id, upserts).
- Projections lag by seconds; the UI that just ticked should update optimistically, not wait for the projection.

## Self-quiz
1. Why not publish to the queue directly after `COMMIT`?
2. What happens if the worker crashes after updating the projection but before marking the event sent?

<details><summary>Answers</summary>

1. A crash between commit and publish loses the event; the outbox makes it part of the same commit.
2. The event is delivered again; an idempotent handler makes the repeat harmless.
</details>
