from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from agents_svc.app import create_app
from agents_svc.gateway import Caps, FakeAdapter, Gateway, InMemoryUsageSink, ModelResponse

TOKEN = "test-internal-token"
BODY = {"user_id": "u1", "session_id": "s1", "message": "start week 10"}
URL = "/internal/agents/interviewer/turn"


def client(token=TOKEN, caps=None, replies=("Question 1",)):
    adapter = FakeAdapter([ModelResponse(text=r, tokens_in=1, tokens_out=1) for r in replies])
    gateway = Gateway(
        adapter=adapter,
        caps=caps or Caps(requests_per_day=50, tokens_per_day=100_000),
        sink=InMemoryUsageSink(),
        now=lambda: datetime(2026, 11, 30, tzinfo=UTC),
    )
    return TestClient(create_app(gateway, token=token)), adapter


def test_healthz():
    test_client, _ = client()
    response = test_client.get("/healthz")
    assert response.status_code == 200
    assert response.json() == {"ok": True}


@pytest.mark.parametrize(
    ("server_token", "headers", "status"),
    [
        (TOKEN, {"x-internal-token": TOKEN}, 200),
        (TOKEN, {}, 401),
        (TOKEN, {"x-internal-token": "wrong"}, 401),
        (TOKEN, {"x-internal-token": ""}, 401),
        (None, {"x-internal-token": ""}, 401),
        (None, {"x-internal-token": "anything"}, 401),
        ("", {"x-internal-token": ""}, 401),
    ],
)
@pytest.mark.parametrize("body", [BODY, {"junk": True}])
def test_service_token_required(server_token, headers, status, body):
    if body is not BODY and status == 200:
        status = 422
    test_client, adapter = client(token=server_token)
    response = test_client.post(URL, json=body, headers=headers)
    assert response.status_code == status
    if status == 401:
        assert adapter.calls == []


def test_turn_returns_agent_reply_and_keeps_session_history():
    test_client, adapter = client(replies=("Question 1", "Question 2"))
    headers = {"x-internal-token": TOKEN}
    first = test_client.post(URL, json=BODY, headers=headers)
    assert first.json() == {"text": "Question 1", "proposals": [], "refused_tools": []}
    test_client.post(URL, json={**BODY, "message": "my answer"}, headers=headers)
    second_prompt = adapter.calls[1][0]
    assert any(m.role == "model" and m.content == "Question 1" for m in second_prompt)


def test_sessions_are_scoped_by_user():
    test_client, adapter = client(replies=("Question 1", "Question 2"))
    headers = {"x-internal-token": TOKEN}
    test_client.post(URL, json=BODY, headers=headers)
    test_client.post(URL, json={**BODY, "user_id": "u2"}, headers=headers)
    assert not any(m.content == "Question 1" for m in adapter.calls[1][0])


@pytest.mark.parametrize(
    ("url", "body", "status"),
    [
        ("/internal/agents/nope/turn", BODY, 404),
        (URL, {**BODY, "message": ""}, 422),
        (URL, {**BODY, "message": "x" * 8001}, 422),
        (URL, {"user_id": "u1", "session_id": "s1"}, 422),
        (URL, {**BODY, "user_id": ""}, 422),
        (URL, {**BODY, "extra": 1}, 422),
    ],
)
def test_bad_requests(url, body, status):
    test_client, adapter = client()
    response = test_client.post(url, json=body, headers={"x-internal-token": TOKEN})
    assert response.status_code == status
    assert adapter.calls == []


def test_cap_reached_returns_429_without_model_call():
    test_client, adapter = client(caps=Caps(requests_per_day=0, tokens_per_day=100))
    response = test_client.post(URL, json=BODY, headers={"x-internal-token": TOKEN})
    assert response.status_code == 429
    assert adapter.calls == []
