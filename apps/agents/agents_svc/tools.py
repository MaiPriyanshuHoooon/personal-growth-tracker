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


ROADMAP_OPS = [
    "rename_plan",
    "set_start_date",
    "update_phase",
    "add_phase",
    "delete_phase",
    "add_week",
    "update_week",
    "delete_week",
]

ROADMAP_DESCRIPTION = (
    "Propose edits to the user's study roadmap for them to approve. Each op is one of: "
    "rename_plan(name); set_start_date(startDate YYYY-MM-DD, shifts every week); "
    "update_phase(phase, name?, targets?, checkpoint?); add_phase(name, targets?, checkpoint?) "
    "appends a phase at the end; delete_phase(phase) removes it with its weeks and tasks; "
    "add_week(topics, phase?) appends a week at the end of the roadmap, "
    "so phase may only be the last phase (default) or one added just before in the same proposal; "
    "update_week(week, topics); delete_week(week). Phase and week numbers refer to the "
    "roadmap as it is now, before any of these ops."
)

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
                                "taskId": {"type": "string"},
                                "date": {"type": "string", "pattern": r"^\d{4}-\d{2}-\d{2}$"},
                            },
                            "required": ["taskId", "date"],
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
    "propose_roadmap_changes": Tool(
        ToolSpec(
            "propose_roadmap_changes",
            ROADMAP_DESCRIPTION,
            {
                "type": "object",
                "properties": {
                    "summary": {"type": "string", "description": "One line the user reads."},
                    "ops": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": 40,
                        "items": {
                            "type": "object",
                            "properties": {
                                "op": {"type": "string", "enum": ROADMAP_OPS},
                                "phase": {"type": "integer", "minimum": 1},
                                "week": {"type": "integer", "minimum": 1},
                                "name": {"type": "string"},
                                "targets": {"type": "string"},
                                "checkpoint": {"type": "string"},
                                "topics": {"type": "string"},
                                "startDate": {
                                    "type": "string",
                                    "pattern": r"^\d{4}-\d{2}-\d{2}$",
                                },
                            },
                            "required": ["op"],
                        },
                    },
                },
                "required": ["summary", "ops"],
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
