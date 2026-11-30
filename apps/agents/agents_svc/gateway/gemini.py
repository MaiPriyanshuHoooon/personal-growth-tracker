import os
from collections.abc import Sequence

from google import genai
from google.genai import types

from agents_svc.gateway.core import DEFAULT_MODEL, Message, ModelResponse, ToolCall, ToolSpec

MAX_OUTPUT_TOKENS = 1024


class GeminiAdapter:
    def __init__(self, model: str | None = None):
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            raise RuntimeError("GEMINI_API_KEY is not set")
        self.model = model or os.environ.get("GEMINI_MODEL", DEFAULT_MODEL)
        self._client = genai.Client(api_key=api_key)

    def generate(self, messages: Sequence[Message], tools: Sequence[ToolSpec]) -> ModelResponse:
        system = "\n\n".join(m.content for m in messages if m.role == "system")
        contents = [
            types.Content(
                role="model" if m.role == "model" else "user",
                parts=[types.Part(text=m.content)],
            )
            for m in messages
            if m.role != "system"
        ]
        declarations = [
            types.FunctionDeclaration(
                name=t.name, description=t.description, parameters_json_schema=t.parameters
            )
            for t in tools
        ]
        config = types.GenerateContentConfig(
            system_instruction=system or None,
            tools=[types.Tool(function_declarations=declarations)] if declarations else None,
            max_output_tokens=MAX_OUTPUT_TOKENS,
            thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW),
        )
        response = self._client.models.generate_content(
            model=self.model, contents=contents, config=config
        )
        usage = response.usage_metadata
        return ModelResponse(
            text=response.text or "",
            tool_calls=[
                ToolCall(name=call.name or "", args=dict(call.args or {}))
                for call in response.function_calls or []
            ],
            tokens_in=(usage.prompt_token_count or 0) if usage else 0,
            tokens_out=(
                (usage.candidates_token_count or 0) + (usage.thoughts_token_count or 0)
                if usage
                else 0
            ),
        )
