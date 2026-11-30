import html
import json
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from agents_svc.gateway import Gateway, Message
from agents_svc.registry import AgentDefinition
from agents_svc.tools import TOOLS

MAX_MODEL_CALLS = 5


@dataclass
class TurnResult:
    text: str
    proposals: list[dict[str, Any]] = field(default_factory=list)
    refused_tools: list[str] = field(default_factory=list)
    history: list[Message] = field(default_factory=list)


def wrap_as_data(text: str) -> str:
    return f"<data>\n{html.escape(text, quote=False)}\n</data>"


def run_turn(
    agent: AgentDefinition,
    gateway: Gateway,
    user_id: str,
    history: Sequence[Message],
    message: str,
) -> TurnResult:
    messages = [
        Message("system", agent.system_prompt),
        *history,
        Message("user", wrap_as_data(message)),
    ]
    allowed = [TOOLS[name] for name in agent.tools if name in TOOLS]
    result = TurnResult(text="")
    for _ in range(MAX_MODEL_CALLS):
        response = gateway.generate(agent.id, user_id, messages, [t.spec for t in allowed])
        result.text = response.text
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
    result.history = [*messages[1:], Message("model", result.text)]
    return result
