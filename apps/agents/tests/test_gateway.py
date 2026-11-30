from datetime import UTC, datetime

import pytest

from agents_svc.gateway import (
    CapExceeded,
    Caps,
    FakeAdapter,
    Gateway,
    InMemoryUsageSink,
    Message,
    ModelResponse,
    UsageRecord,
)
from agents_svc.gateway.gemini import GeminiAdapter

NOW = datetime(2026, 11, 30, 10, 0, tzinfo=UTC)
YESTERDAY = datetime(2026, 11, 29, 10, 0, tzinfo=UTC)
HELLO = [Message(role="user", content="hi")]


def record(user_id="u1", tokens=10, status="ok", at=NOW):
    return UsageRecord(
        agent="interviewer",
        user_id=user_id,
        tokens_in=tokens,
        tokens_out=0,
        latency_ms=1,
        status=status,
        at=at,
    )


def make_gateway(sink, caps, adapter=None):
    adapter = adapter or FakeAdapter([ModelResponse(text="ok", tokens_in=3, tokens_out=4)])
    return Gateway(adapter=adapter, caps=caps, sink=sink, now=lambda: NOW), adapter


@pytest.mark.parametrize(
    ("prior", "caps", "allowed"),
    [
        ([], Caps(requests_per_day=1, tokens_per_day=100), True),
        ([record()], Caps(requests_per_day=1, tokens_per_day=100), False),
        ([record(tokens=100)], Caps(requests_per_day=5, tokens_per_day=100), False),
        ([record(tokens=99)], Caps(requests_per_day=5, tokens_per_day=100), True),
        ([record(user_id="u2")], Caps(requests_per_day=1, tokens_per_day=100), True),
        ([record(at=YESTERDAY)], Caps(requests_per_day=1, tokens_per_day=100), True),
        ([record(status="capped")], Caps(requests_per_day=1, tokens_per_day=100), True),
        ([record(status="error")], Caps(requests_per_day=1, tokens_per_day=100), False),
    ],
)
def test_caps_checked_before_every_call(prior, caps, allowed):
    sink = InMemoryUsageSink(prior)
    gateway, adapter = make_gateway(sink, caps)
    if allowed:
        assert gateway.generate("interviewer", "u1", HELLO, []).text == "ok"
        assert len(adapter.calls) == 1
    else:
        with pytest.raises(CapExceeded):
            gateway.generate("interviewer", "u1", HELLO, [])
        assert adapter.calls == []
        assert sink.records[-1].status == "capped"


def test_usage_record_per_call():
    sink = InMemoryUsageSink()
    gateway, _ = make_gateway(sink, Caps(requests_per_day=5, tokens_per_day=1000))
    gateway.generate("interviewer", "u1", HELLO, [])
    [usage] = sink.records
    assert (usage.agent, usage.user_id, usage.tokens_in, usage.tokens_out, usage.status) == (
        "interviewer",
        "u1",
        3,
        4,
        "ok",
    )
    assert usage.latency_ms >= 0


def test_adapter_error_is_logged_and_raised():
    class Boom:
        def generate(self, messages, tools):
            raise RuntimeError("model down")

    sink = InMemoryUsageSink()
    gateway, _ = make_gateway(sink, Caps(requests_per_day=5, tokens_per_day=1000), Boom())
    with pytest.raises(RuntimeError):
        gateway.generate("interviewer", "u1", HELLO, [])
    assert sink.records[-1].status == "error"


@pytest.mark.parametrize(
    ("env", "expected"),
    [
        ({}, Caps(requests_per_day=50, tokens_per_day=100_000)),
        (
            {"AGENTS_DAILY_REQUEST_CAP": "3", "AGENTS_DAILY_TOKEN_CAP": "500"},
            Caps(requests_per_day=3, tokens_per_day=500),
        ),
    ],
)
def test_caps_from_env(monkeypatch, env, expected):
    monkeypatch.delenv("AGENTS_DAILY_REQUEST_CAP", raising=False)
    monkeypatch.delenv("AGENTS_DAILY_TOKEN_CAP", raising=False)
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    assert Caps.from_env() == expected


@pytest.mark.parametrize(
    ("env", "model", "constructs"),
    [
        ({"GEMINI_API_KEY": "test-key"}, "gemini-3.5-flash", True),
        ({"GEMINI_API_KEY": "test-key", "GEMINI_MODEL": "gemini-x"}, "gemini-x", True),
        ({}, None, False),
    ],
)
def test_gemini_adapter_construction_without_network(monkeypatch, env, model, constructs):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    if constructs:
        assert GeminiAdapter().model == model
    else:
        with pytest.raises(RuntimeError, match="GEMINI_API_KEY"):
            GeminiAdapter()


class RecordingModels:
    def __init__(self, usage):
        self.usage = usage
        self.config = None

    def generate_content(self, model, contents, config):
        from types import SimpleNamespace

        self.config = config
        return SimpleNamespace(text="hi", function_calls=None, usage_metadata=self.usage)


@pytest.mark.parametrize(
    ("thoughts", "tokens_out"),
    [(None, 7), (0, 7), (40, 47)],
)
def test_gemini_adapter_bounds_output_and_counts_thinking(monkeypatch, thoughts, tokens_out):
    from types import SimpleNamespace

    from google.genai import types

    from agents_svc.gateway.core import Message

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    adapter = GeminiAdapter()
    models = RecordingModels(
        SimpleNamespace(
            prompt_token_count=3, candidates_token_count=7, thoughts_token_count=thoughts
        )
    )
    adapter._client = SimpleNamespace(models=models)
    response = adapter.generate([Message(role="user", content="hello")], [])
    assert (response.tokens_in, response.tokens_out) == (3, tokens_out)
    assert models.config.max_output_tokens == 1024
    assert models.config.thinking_config.thinking_level == types.ThinkingLevel.LOW
