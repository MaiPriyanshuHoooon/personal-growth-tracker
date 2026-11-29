# 007 LLM gateway and adapter pattern

⭐ Key: **All model calls go through one gateway with one interface; each provider is an adapter behind it, and the gateway logs usage and refuses calls over the cap.**

## What it is
- **Adapter**: a class that turns one common interface (`generate`, `stream`) into a specific provider's SDK calls.
- **Gateway**: the single entry point that picks the adapter, checks caps, times the call and logs tokens and cost.
- Agents never import a provider SDK directly; they only know the gateway.

## Why we use it here
- Only a Gemini key today; adding Groq or Ollama later is one new adapter file.
- Budget ₹0: per-user, per-agent and per-day caps are checked before the call, so we refuse instead of getting billed.
- `agent_runs` gives a usage dashboard and debugging data.

## Diagram
```mermaid
classDiagram
  class ModelAdapter {
    <<Protocol>>
    +generate(request) Response
    +stream(request) Iterator~Chunk~
  }
  class GeminiAdapter
  class GroqAdapter
  class AiGateway {
    +call(agent, user_id, request) Response
    -check_caps()
    -log_run()
  }
  ModelAdapter <|.. GeminiAdapter
  ModelAdapter <|.. GroqAdapter : later
  AiGateway --> ModelAdapter
  AiGateway --> agent_runs : tokens, cost, latency
```

## Python shape
```python
class ModelAdapter(Protocol):
    async def generate(self, request: ModelRequest) -> ModelResponse: ...

class AiGateway:
    async def call(self, agent: str, user_id: str, request: ModelRequest) -> ModelResponse:
        if await self.usage.over_cap(user_id, agent):
            raise CapExceeded(agent)
        started = time.monotonic()
        response = await self.adapter.generate(request)
        await self.usage.log(user_id, agent, response.tokens_in, response.tokens_out, time.monotonic() - started)
        return response
```
- `Protocol` = structural typing: any class with a matching `generate` fits, no inheritance needed (like a TS interface).

## Where it lives in this repo
- `apps/agents/gateway/` adapters, caps, usage logging (planned)
- `agent_runs` table: `agent, tokens_in, tokens_out, cost_usd, status` (planned)

## Gotcha
- Gemini free tier may use prompts to improve Google products: no secrets or personal data in prompts, "use my data" is off by default.
- Count failed and refused calls too, or the caps undercount retries.

## Self-quiz
1. Where is the cap checked, before or after the provider call, and why?
2. What changes to add Groq?

<details><summary>Answers</summary>

1. Before: a refused call costs nothing; checking after means you already paid.
2. One `GroqAdapter` implementing `ModelAdapter`, plus config to choose it. Agents do not change.
</details>
