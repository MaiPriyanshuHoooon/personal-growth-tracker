# 009 Agent state and ADK sessions

⭐ Key: **The model forgets everything between calls; "state matters" means we store where the conversation is, and every turn reads and updates that state.**

## What it is
- **Session**: one conversation thread: its events (messages, tool calls) plus a `state` dict.
- **State**: key-value facts the agent needs next turn (phase, question number, hint level, scores).
- **Runner**: takes a user message, loads the session, runs the agent loop, saves new events and state changes.

## Why we use it here
- A mock interview is a process, not a chat. The interviewer must know: which question, how many hints given, when to wrap up.
- Without stored state, the model guesses its place from the transcript and drifts (skips probes, gives the answer away).

## Diagram
```mermaid
stateDiagram-v2
  [*] --> setup: pick round, topics (2/3 this week, 1/3 weeks -3/-6)
  setup --> question
  question --> probe: answer given
  probe --> question: solid → next n
  probe --> hint: stuck
  hint --> hint: still stuck (level 0..3)
  hint --> probe: progress
  question --> wrapup: n == total or time up
  wrapup --> [*]: scorecard, 3 gaps, cards via tools
```

## ADK in Python
```python
session_service = DatabaseSessionService(db_url=settings.database_url)
runner = Runner(agent=interviewer, app_name="pgt", session_service=session_service)

session = await session_service.create_session(
    app_name="pgt", user_id=user_id,
    state={"phase": "setup", "question_no": 0, "hint_level": 0})

async def give_hint(tool_context: ToolContext) -> dict:
    level = min(tool_context.state["hint_level"] + 1, 3)
    tool_context.state["hint_level"] = level
    tool_context.state["phase"] = "hint"
    return {"hint_level": level}

async for event in runner.run_async(user_id=user_id, session_id=session.id,
                                    new_message=types.Content(role="user", parts=[types.Part(text=answer)])):
    ...
```
- Instructions can read state with `{phase}` placeholders. Key prefixes: `user:` (across sessions), `app:` (global), `temp:` (this turn only).

## Where it lives in this repo
- `apps/agents/` interviewer agent and tools (planned)
- ADK sessions stored in Postgres; results in `mock_sessions`, `rounds(hints_level)`, `scores` (planned)

## Gotcha
- Change state through tools / `tool_context.state` or event deltas. Editing a fetched session object directly is not saved.
- Let code enforce transitions (e.g. hint level max 3); don't trust the model to count.

## Self-quiz
1. Where does `hint_level` live, and why not just in the prompt text?
2. What does the `temp:` prefix mean?

<details><summary>Answers</summary>

1. In session state, saved by the session service; prompt text is rebuilt every turn and the model can't reliably count from it.
2. The value lasts only for the current invocation and is not persisted (good for the scoped API token).
</details>
