from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from agents_svc.gateway import ToolSpec
from agents_svc.interviewer.weeks import WEEK_TOPICS


@dataclass(frozen=True)
class Tool:
    spec: ToolSpec
    read: Callable[[str, dict[str, Any]], Any] | None = None

    @property
    def writes(self) -> bool:
        return self.read is None

    def run(self, user_id: str, args: dict[str, Any]) -> Any:
        if self.read is None:
            return {
                "kind": "proposal",
                "status": "pending",
                "tool": self.spec.name,
                "user_id": user_id,
                "payload": args,
            }
        return self.read(user_id, args)


def _week_topics(_user_id: str, args: dict[str, Any]) -> Any:
    week = args.get("week")
    if not isinstance(week, int) or week not in WEEK_TOPICS:
        return {"error": "week must be an integer from 1 to 34"}
    return {"week": week, "topics": list(WEEK_TOPICS[week])}


TOOLS: dict[str, Tool] = {
    "get_week_topics": Tool(
        ToolSpec(
            "get_week_topics",
            "Topics planned for a study week (1-34).",
            {"type": "object", "properties": {"week": {"type": "integer"}}, "required": ["week"]},
        ),
        read=_week_topics,
    ),
    "propose_cards": Tool(
        ToolSpec(
            "propose_cards",
            "Propose 3-5 flashcards for the user to approve.",
            {
                "type": "object",
                "properties": {
                    "cards": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {"front": {"type": "string"}, "back": {"type": "string"}},
                            "required": ["front", "back"],
                        },
                    }
                },
                "required": ["cards"],
            },
        ),
    ),
    "propose_plan": Tool(
        ToolSpec(
            "propose_plan",
            "Propose a guitar practice plan of up to 4 weeks for the user to approve.",
            {
                "type": "object",
                "properties": {
                    "weeks": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": 4,
                        "items": {
                            "type": "object",
                            "properties": {
                                "week": {"type": "integer"},
                                "days": {
                                    "type": "array",
                                    "items": {
                                        "type": "object",
                                        "properties": {
                                            "offset": {
                                                "type": "integer",
                                                "minimum": 0,
                                                "maximum": 27,
                                            },
                                            "title": {"type": "string"},
                                            "minutes": {"type": "integer"},
                                        },
                                        "required": ["offset", "title", "minutes"],
                                    },
                                },
                            },
                            "required": ["week", "days"],
                        },
                    }
                },
                "required": ["weeks"],
            },
        ),
    ),
    "propose_scorecard": Tool(
        ToolSpec(
            "propose_scorecard",
            "Propose the wrap-up scorecard for the user to approve.",
            {
                "type": "object",
                "properties": {"scorecard": {"type": "object"}},
                "required": ["scorecard"],
            },
        ),
    ),
    "propose_reschedule": Tool(
        ToolSpec(
            "propose_reschedule",
            "Propose moving tasks to new dates for the user to approve.",
            {
                "type": "object",
                "properties": {
                    "moves": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "task_id": {"type": "string"},
                                "date": {"type": "string", "pattern": r"^\d{4}-\d{2}-\d{2}$"},
                            },
                            "required": ["task_id", "date"],
                        },
                    }
                },
                "required": ["moves"],
            },
        ),
    ),
    "propose_track": Tool(
        ToolSpec(
            "propose_track",
            "Propose a new tracker for the user to approve.",
            {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "template": {
                        "type": "string",
                        "enum": ["course", "skill", "habit", "project", "reading", "blank"],
                    },
                    "metrics": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {"label": {"type": "string"}, "type": {"type": "string"}},
                            "required": ["label", "type"],
                        },
                    },
                },
                "required": ["name", "template", "metrics"],
            },
        ),
    ),
    "propose_application": Tool(
        ToolSpec(
            "propose_application",
            "Propose a job application entry for the user to approve.",
            {
                "type": "object",
                "properties": {
                    "company": {"type": "string"},
                    "role": {"type": "string"},
                    "stage": {
                        "type": "string",
                        "enum": ["wishlist", "applied", "screen", "interview", "offer", "rejected"],
                    },
                },
                "required": ["company", "role", "stage"],
            },
        ),
    ),
}
