import copy
import json
from datetime import UTC, datetime

import pytest

from agents_svc.gateway import Caps, FakeAdapter, Gateway, InMemoryUsageSink, ModelResponse
from agents_svc.interviewer.scorecard import ScorecardInvalid, request_scorecard
from agents_svc.registry import REGISTRY

CRITERIA = ["correctness", "problem_solving", "communication", "depth", "hint_handling"]
VALID = {
    "criteria": {name: {"score": 3, "evidence": "explained the trade-off"} for name in CRITERIA},
    "signal": "borderline",
    "gaps": [{"topic": f"gap {i}", "relearn": "episode 3.2"} for i in range(3)],
    "model_answers": [{"question": "q1", "outline": "hash map, O(n)"}],
    "flashcards": [{"front": f"q{i}", "back": f"a{i}"} for i in range(3)],
}


def mutated(path, value):
    data = copy.deepcopy(VALID)
    target = data
    for key in path[:-1]:
        target = target[key]
    if value is None:
        del target[path[-1]]
    else:
        target[path[-1]] = value
    return data


def gateway_with(*texts):
    adapter = FakeAdapter([ModelResponse(text=t, tokens_in=1, tokens_out=1) for t in texts])
    gateway = Gateway(
        adapter=adapter,
        caps=Caps(requests_per_day=50, tokens_per_day=100_000),
        sink=InMemoryUsageSink(),
        now=lambda: datetime(2026, 11, 30, tzinfo=UTC),
    )
    return gateway, adapter


def scorecard_call(*texts):
    gateway, adapter = gateway_with(*texts)
    return request_scorecard(REGISTRY["interviewer"], gateway, "u1", []), adapter


@pytest.mark.parametrize(
    ("texts", "model_calls"),
    [
        ([json.dumps(VALID)], 1),
        ([f"```json\n{json.dumps(VALID)}\n```"], 1),
        (["not json", json.dumps(VALID)], 2),
        ([json.dumps(mutated(["signal"], "great")), json.dumps(VALID)], 2),
    ],
)
def test_valid_scorecard_after_at_most_one_retry(texts, model_calls):
    scorecard, adapter = scorecard_call(*texts)
    assert scorecard.signal == "borderline"
    assert len(scorecard.gaps) == 3
    assert len(adapter.calls) == model_calls


@pytest.mark.parametrize(
    "bad",
    [
        "not json",
        json.dumps(mutated(["gaps"], VALID["gaps"][:2])),
        json.dumps(mutated(["flashcards"], VALID["flashcards"][:2])),
        json.dumps(mutated(["flashcards"], VALID["flashcards"] * 2)),
        json.dumps(mutated(["criteria", "depth", "score"], 6)),
        json.dumps(mutated(["criteria", "depth", "score"], 0)),
        json.dumps(mutated(["criteria", "depth", "evidence"], "")),
        json.dumps(mutated(["criteria", "hint_handling"], None)),
        json.dumps(mutated(["signal"], "great")),
    ],
)
def test_bad_scorecard_twice_raises(bad):
    with pytest.raises(ScorecardInvalid):
        scorecard_call(bad, bad)


def test_retry_tells_model_what_was_wrong():
    _, adapter = scorecard_call("not json", json.dumps(VALID))
    retry_messages = adapter.calls[1][0]
    assert "invalid" in retry_messages[-1].content.lower()
