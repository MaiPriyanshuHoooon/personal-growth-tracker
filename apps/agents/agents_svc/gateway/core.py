import os
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from typing import Any, Literal, Protocol
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")
DEFAULT_MODEL = "gemini-3.8-flash"

Role = Literal["system", "user", "model", "tool"]
Status = Literal["ok", "error", "capped"]


@dataclass(frozen=True)
class Message:
    role: Role
    content: str


@dataclass(frozen=True)
class ToolCall:
    name: str
    args: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    parameters: dict[str, Any]


@dataclass(frozen=True)
class ModelResponse:
    text: str = ""
    tool_calls: list[ToolCall] = field(default_factory=list)
    tokens_in: int = 0
    tokens_out: int = 0


class ModelAdapter(Protocol):
    def generate(self, messages: Sequence[Message], tools: Sequence[ToolSpec]) -> ModelResponse: ...


class FakeAdapter:
    def __init__(self, responses: Sequence[ModelResponse]):
        self.responses = list(responses)
        self.calls: list[tuple[list[Message], list[ToolSpec]]] = []

    def generate(self, messages: Sequence[Message], tools: Sequence[ToolSpec]) -> ModelResponse:
        self.calls.append((list(messages), list(tools)))
        return self.responses.pop(0)


class CapExceeded(Exception):
    pass


@dataclass(frozen=True)
class Caps:
    requests_per_day: int
    tokens_per_day: int

    @classmethod
    def from_env(cls) -> "Caps":
        return cls(
            requests_per_day=int(os.environ.get("AGENTS_DAILY_REQUEST_CAP", "50")),
            tokens_per_day=int(os.environ.get("AGENTS_DAILY_TOKEN_CAP", "100000")),
        )


@dataclass(frozen=True)
class UsageRecord:
    agent: str
    user_id: str
    tokens_in: int
    tokens_out: int
    latency_ms: float
    status: Status
    at: datetime


class InMemoryUsageSink:
    def __init__(self, records: Sequence[UsageRecord] = ()):
        self.records = list(records)

    def write(self, record: UsageRecord) -> None:
        self.records.append(record)

    def for_user_on(self, user_id: str, day: date) -> list[UsageRecord]:
        return [
            r for r in self.records if r.user_id == user_id and r.at.astimezone(IST).date() == day
        ]


class UsageSink(Protocol):
    def write(self, record: UsageRecord) -> None: ...

    def for_user_on(self, user_id: str, day: date) -> list[UsageRecord]: ...


class Gateway:
    def __init__(
        self,
        adapter: ModelAdapter,
        caps: Caps,
        sink: UsageSink,
        now: Callable[[], datetime] = lambda: datetime.now(UTC),
    ):
        self.adapter = adapter
        self.caps = caps
        self.sink = sink
        self.now = now

    def generate(
        self, agent: str, user_id: str, messages: Sequence[Message], tools: Sequence[ToolSpec]
    ) -> ModelResponse:
        at = self.now()
        used = [
            r
            for r in self.sink.for_user_on(user_id, at.astimezone(IST).date())
            if r.status != "capped"
        ]
        if (
            len(used) >= self.caps.requests_per_day
            or sum(r.tokens_in + r.tokens_out for r in used) >= self.caps.tokens_per_day
        ):
            self.sink.write(UsageRecord(agent, user_id, 0, 0, 0, "capped", at))
            raise CapExceeded(f"daily AI cap reached for {agent}")
        started = time.perf_counter()
        try:
            response = self.adapter.generate(messages, tools)
        except Exception:
            self.sink.write(UsageRecord(agent, user_id, 0, 0, self._ms(started), "error", at))
            raise
        self.sink.write(
            UsageRecord(
                agent, user_id, response.tokens_in, response.tokens_out, self._ms(started), "ok", at
            )
        )
        return response

    @staticmethod
    def _ms(started: float) -> float:
        return (time.perf_counter() - started) * 1000
