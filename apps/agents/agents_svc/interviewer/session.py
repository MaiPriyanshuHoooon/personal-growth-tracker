from dataclasses import dataclass, replace
from typing import Literal

from agents_svc.interviewer.weeks import WEEK_TOPICS

State = Literal["setup", "question", "probe", "hint", "wrapup"]
MAX_HINT = 3

_IN_ROUND = frozenset({"ask", "probe", "hint", "wrapup"})
_ALLOWED: dict[State, frozenset[str]] = {
    "setup": frozenset({"ask"}),
    "question": _IN_ROUND,
    "probe": _IN_ROUND,
    "hint": _IN_ROUND,
    "wrapup": frozenset(),
}


class IllegalTransition(ValueError):
    pass


@dataclass(frozen=True)
class Session:
    state: State = "setup"
    question: int = 0
    hint_level: int = 0
    hints_reached: tuple[int, ...] = ()


def transition(session: Session, event: str) -> Session:
    if event not in _ALLOWED[session.state]:
        raise IllegalTransition(f"{event} not allowed in {session.state}")
    finished = session.hints_reached + ((session.hint_level,) if session.question else ())
    if event == "ask":
        return Session("question", session.question + 1, 0, finished)
    if event == "hint":
        if session.hint_level >= MAX_HINT:
            raise IllegalTransition("hint ladder already at the answer")
        return replace(session, state="hint", hint_level=session.hint_level + 1)
    if event == "wrapup":
        return replace(session, state="wrapup", hints_reached=finished)
    return replace(session, state="probe")


def select_topics(week: int, count: int) -> list[tuple[int, str]]:
    if week not in WEEK_TOPICS:
        raise ValueError(f"unknown week {week}")
    review_weeks = [w for w in (week - 3, week - 6) if w in WEEK_TOPICS] or [week]
    current = WEEK_TOPICS[week]
    picks: list[tuple[int, str]] = []
    for slot in range(count):
        if slot % 3 == 2:
            review = slot // 3
            source = review_weeks[review % len(review_weeks)]
            topics = WEEK_TOPICS[source]
            picks.append((source, topics[(review // len(review_weeks)) % len(topics)]))
        else:
            index = slot - slot // 3
            picks.append((week, current[index % len(current)]))
    return picks
