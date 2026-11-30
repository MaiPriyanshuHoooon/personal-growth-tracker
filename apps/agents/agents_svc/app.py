import hmac
import json
import os
import re
from collections.abc import Iterator

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field

from agents_svc.gateway import CapExceeded, Caps, Gateway, InMemoryUsageSink
from agents_svc.registry import REGISTRY
from agents_svc.runner import HistoryItem, run_turn


class TurnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    user_id: str = Field(min_length=1, max_length=64)
    session_id: str = Field(min_length=1, max_length=64)
    message: str = Field(min_length=1, max_length=8000)
    history: list[HistoryItem] = Field(default=[], max_length=60)


def ndjson_lines(outcome: dict[str, object]) -> Iterator[str]:
    text = str(outcome["text"])
    for chunk in re.findall(r"\S+\s*|\s+", text):
        yield json.dumps({"type": "delta", "text": chunk}) + "\n"
    yield json.dumps({"type": "done", **outcome}) + "\n"


def create_app(gateway: Gateway, token: str | None = None) -> FastAPI:
    expected = (token if token is not None else os.environ.get("INTERNAL_TOKEN", "")).encode()
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    def require_service_token(x_internal_token: str = Header(default="")) -> None:
        if not expected or not hmac.compare_digest(x_internal_token.encode(), expected):
            raise HTTPException(status_code=401, detail="unauthorized")

    @app.get("/healthz")
    def healthz() -> dict[str, bool]:
        return {"ok": True}

    def execute(agent_id: str, body: TurnRequest) -> dict[str, object]:
        agent = REGISTRY.get(agent_id)
        if agent is None:
            raise HTTPException(status_code=404, detail="unknown agent")
        try:
            result = run_turn(agent, gateway, body.user_id, body.history, body.message)
        except CapExceeded as cap:
            raise HTTPException(status_code=429, detail="daily AI cap reached") from cap
        return {
            "text": result.text,
            "proposals": result.proposals,
            "refused_tools": result.refused_tools,
            "usage": {
                "tokens_in": result.tokens_in,
                "tokens_out": result.tokens_out,
                "model": agent.model,
            },
        }

    @app.post("/internal/agents/{agent_id}/turn", dependencies=[Depends(require_service_token)])
    def turn(agent_id: str, body: TurnRequest) -> dict[str, object]:
        return execute(agent_id, body)

    @app.post("/internal/agents/{agent_id}/stream", dependencies=[Depends(require_service_token)])
    def stream(agent_id: str, body: TurnRequest) -> StreamingResponse:
        outcome = execute(agent_id, body)
        return StreamingResponse(ndjson_lines(outcome), media_type="application/x-ndjson")

    return app


def app_from_env() -> FastAPI:
    from agents_svc.gateway.gemini import GeminiAdapter

    if len(os.environ.get("INTERNAL_TOKEN", "")) < 32:
        raise RuntimeError("INTERNAL_TOKEN must be at least 32 characters")
    return create_app(Gateway(GeminiAdapter(), Caps.from_env(), InMemoryUsageSink()))
