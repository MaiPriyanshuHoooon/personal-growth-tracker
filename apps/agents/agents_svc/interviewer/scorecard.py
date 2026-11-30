import json
import re
from collections.abc import Sequence
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from agents_svc.gateway import Gateway, Message
from agents_svc.registry import AgentDefinition


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Criterion(Strict):
    score: int = Field(ge=1, le=5)
    evidence: str = Field(min_length=1, max_length=500)


class Criteria(Strict):
    correctness: Criterion
    problem_solving: Criterion
    communication: Criterion
    depth: Criterion
    hint_handling: Criterion


class Gap(Strict):
    topic: str = Field(min_length=1, max_length=200)
    relearn: str = Field(min_length=1, max_length=200)


class ModelAnswer(Strict):
    question: str = Field(min_length=1, max_length=500)
    outline: str = Field(min_length=1, max_length=2000)


class Flashcard(Strict):
    front: str = Field(min_length=1, max_length=500)
    back: str = Field(min_length=1, max_length=1000)


class Scorecard(Strict):
    criteria: Criteria
    signal: Literal["pass", "borderline", "fail"]
    gaps: list[Gap] = Field(min_length=3, max_length=3)
    model_answers: list[ModelAnswer] = Field(default_factory=list, max_length=20)
    flashcards: list[Flashcard] = Field(min_length=3, max_length=5)


class ScorecardInvalid(Exception):
    pass


WRAPUP_REQUEST = "Wrap up now. Reply with only a JSON object matching this schema:\n" + json.dumps(
    Scorecard.model_json_schema()
)
_FENCE = re.compile(r"^```(?:json)?\s*(.*?)\s*```$", re.DOTALL)


def _parse(text: str) -> Scorecard:
    stripped = text.strip()
    fenced = _FENCE.match(stripped)
    return Scorecard.model_validate_json(fenced.group(1) if fenced else stripped)


def request_scorecard(
    agent: AgentDefinition, gateway: Gateway, user_id: str, history: Sequence[Message]
) -> Scorecard:
    messages = [Message("system", agent.system_prompt), *history, Message("user", WRAPUP_REQUEST)]
    reply = gateway.generate(agent.id, user_id, messages, []).text
    try:
        return _parse(reply)
    except ValidationError as first:
        retry = [
            *messages,
            Message("model", reply),
            Message(
                "user",
                f"That scorecard was invalid: {first.errors(include_input=False)}. "
                "Reply again with only the corrected JSON.",
            ),
        ]
        try:
            return _parse(gateway.generate(agent.id, user_id, retry, []).text)
        except ValidationError as second:
            raise ScorecardInvalid("model returned an invalid scorecard twice") from second
