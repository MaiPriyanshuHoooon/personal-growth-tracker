import pytest

from agents_svc.interviewer.session import (
    IllegalTransition,
    Session,
    select_topics,
    transition,
)
from agents_svc.interviewer.weeks import WEEK_TOPICS


def run(events):
    session = Session()
    for event in events:
        session = transition(session, event)
    return session


@pytest.mark.parametrize(
    ("events", "state", "question", "hint"),
    [
        ([], "setup", 0, 0),
        (["ask"], "question", 1, 0),
        (["ask", "probe"], "probe", 1, 0),
        (["ask", "hint"], "hint", 1, 1),
        (["ask", "hint", "hint", "hint"], "hint", 1, 3),
        (["ask", "hint", "probe"], "probe", 1, 1),
        (["ask", "hint", "ask"], "question", 2, 0),
        (["ask", "probe", "ask", "wrapup"], "wrapup", 2, 0),
        (["ask", "hint", "hint", "wrapup"], "wrapup", 1, 2),
    ],
)
def test_legal_transitions(events, state, question, hint):
    session = run(events)
    assert (session.state, session.question, session.hint_level) == (state, question, hint)


@pytest.mark.parametrize(
    "events",
    [
        ["probe"],
        ["hint"],
        ["wrapup"],
        ["ask", "hint", "hint", "hint", "hint"],
        ["ask", "wrapup", "ask"],
        ["ask", "wrapup", "probe"],
        ["ask", "wrapup", "wrapup"],
        ["ask", "jump"],
    ],
)
def test_illegal_transitions_rejected(events):
    with pytest.raises(IllegalTransition):
        run(events)


def test_hint_ladder_reached_is_recorded_per_question():
    session = run(["ask", "hint", "hint", "ask", "ask", "hint", "wrapup"])
    assert session.hints_reached == (2, 0, 1)


def test_week_table_covers_weeks_1_to_34():
    assert sorted(WEEK_TOPICS) == list(range(1, 35))
    assert all(WEEK_TOPICS[week] for week in WEEK_TOPICS)
    assert WEEK_TOPICS[27] == WEEK_TOPICS[34]


@pytest.mark.parametrize(
    ("week", "count", "weeks"),
    [
        (10, 3, [10, 10, 7]),
        (10, 6, [10, 10, 7, 10, 10, 4]),
        (10, 9, [10, 10, 7, 10, 10, 4, 10, 10, 7]),
        (5, 6, [5, 5, 2, 5, 5, 2]),
        (2, 3, [2, 2, 2]),
        (1, 6, [1, 1, 1, 1, 1, 1]),
    ],
)
def test_topic_selection_two_thirds_current_one_third_review(week, count, weeks):
    picks = select_topics(week, count)
    assert [w for w, _ in picks] == weeks
    assert all(topic in WEEK_TOPICS[w] for w, topic in picks)


def test_topic_selection_rotates_current_week_topics():
    picks = select_topics(10, 3)
    assert picks[0][1] != picks[1][1]


@pytest.mark.parametrize("week", [0, 35, -1])
def test_topic_selection_rejects_unknown_week(week):
    with pytest.raises(ValueError):
        select_topics(week, 3)
