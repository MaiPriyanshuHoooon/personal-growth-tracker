# 008 Agent tool loop

⭐ Key: **The model never runs code; it asks for a tool by name with arguments, our code runs it and sends the result back, and this repeats until the model answers in text.**

## What it is
- **Tool**: a function we expose with a name, description and JSON schema for its arguments.
- **Loop**: prompt + tool list → model returns either text (done) or a `function_call` → we execute → append the result → call the model again.
- **Agent** = model + instructions + tools + this loop. ADK's `Runner` runs the loop for us.

## Why we use it here
- Agents need real data (today's tasks, weak topics) and must act (create cards, propose plan changes).
- Tools call the TS API's internal endpoints with a short-lived user-scoped token, so the agent has exactly the user's permissions, no more.
- Write tools only create a `proposal`; the user approves in the UI.

## Diagram
```mermaid
sequenceDiagram
  participant U as User (PWA)
  participant API as TS API
  participant R as ADK Runner (apps/agents)
  participant M as Gemini
  participant T as Tool fn
  U->>API: "What should I revise today?"
  API->>R: run(agent, user, msg, scoped token)
  loop until text answer
    R->>M: history + tool schemas
    M-->>R: function_call get_due_cards
    R->>T: get_due_cards()
    T->>API: GET /internal/cards/due (token)
    API-->>T: 6 cards (authz by userId)
    T-->>R: result
    R->>M: function_response
  end
  M-->>R: text answer
  R-->>API: stream events
  API-->>U: SSE stream
```
- Excalidraw: [diagrams/008-agent-tool-loop.excalidraw](diagrams/008-agent-tool-loop.excalidraw)

## Tool shape (ADK, Python)
```python
async def get_due_cards(tool_context: ToolContext) -> dict:
    return await internal_api.get("/internal/cards/due", token=tool_context.state["temp:api_token"])

revision_coach = LlmAgent(name="revision_coach", model="gemini-2.5-flash",
                          instruction="Help the user revise. Use tools for facts.", tools=[get_due_cards])
```
- ADK reads the function name, docstring and type hints to build the tool schema.

## Where it lives in this repo
- `apps/agents/` agent registry and tools (planned)
- Internal endpoints in `apps/api/src/modules/<m>/routes.ts` (planned)
- `tool_calls(args, result, approved)` table for audit (planned)

## Gotcha
- Cap the loop (max steps). A model can call tools forever.
- Tool results are untrusted data: a card or imported page can contain "ignore your instructions". Never let it widen permissions.

## Self-quiz
1. Who executes `get_due_cards`, the model or our code?
2. Why do write tools create proposals instead of writing?

<details><summary>Answers</summary>

1. Our code. The model only outputs the name and arguments.
2. Prompt injection or a bad guess can't change data without the user's approval (excessive agency defence).
</details>
