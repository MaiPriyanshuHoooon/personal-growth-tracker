import html
import json
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from agents_svc.gateway import Gateway, Message
from agents_svc.registry import AgentDefinition
from agents_svc.tools import TOOLS

MAX_MODEL_CALLS = 5


class HistoryItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["user", "model"]
    text: str = Field(max_length=8000)


@dataclass
class TurnResult:
    text: str
    proposals: list[dict[str, Any]] = field(default_factory=list)
    refused_tools: list[str] = field(default_factory=list)
    tokens_in: int = 0
    tokens_out: int = 0


def wrap_as_data(text: str) -> str:
    return f"<data>\n{html.escape(text, quote=False)}\n</data>"


def run_turn(
    agent: AgentDefinition,
    gateway: Gateway,
    user_id: str,
    history: Sequence[HistoryItem],
    message: str,
) -> TurnResult:
    messages = [
        Message("system", agent.system_prompt),
        *(
            Message(item.role, wrap_as_data(item.text) if item.role == "user" else item.text)
            for item in history
        ),
        Message("user", wrap_as_data(message)),
    ]
    allowed = [TOOLS[name] for name in agent.tools if name in TOOLS]
    result = TurnResult(text="")
    for _ in range(MAX_MODEL_CALLS):
        response = gateway.generate(agent.id, user_id, messages, [t.spec for t in allowed])
        result.text = response.text
        result.tokens_in += response.tokens_in
        result.tokens_out += response.tokens_out
        if not response.tool_calls:
            break
        messages.append(
            Message("model", response.text or ", ".join(c.name for c in response.tool_calls))
        )
        for call in response.tool_calls:
            if call.name in agent.tools and call.name in TOOLS:
                output = TOOLS[call.name].run(user_id, call.args)
                if TOOLS[call.name].writes:
                    result.proposals.append(output)
            else:
                result.refused_tools.append(call.name)
                output = {"error": f"tool {call.name} is not allowed"}
            payload = json.dumps({"tool": call.name, "result": output})
            messages.append(Message("tool", wrap_as_data(payload)))
    else:
        final = gateway.generate(agent.id, user_id, messages, [])
        result.text = final.text
        result.tokens_in += final.tokens_in
        result.tokens_out += final.tokens_out
    return result
