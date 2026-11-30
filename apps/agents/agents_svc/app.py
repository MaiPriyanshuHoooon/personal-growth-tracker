import hmac
import os

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from agents_svc.gateway import CapExceeded, Caps, Gateway, InMemoryUsageSink, Message
from agents_svc.registry import REGISTRY
from agents_svc.runner import run_turn


class TurnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    user_id: str = Field(min_length=1, max_length=64)
    session_id: str = Field(min_length=1, max_length=64)
    message: str = Field(min_length=1, max_length=8000)


def create_app(gateway: Gateway, token: str | None = None) -> FastAPI:
    expected = (token if token is not None else os.environ.get("INTERNAL_TOKEN", "")).encode()
    sessions: dict[tuple[str, str, str], list[Message]] = {}
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    def require_service_token(x_internal_token: str = Header(default="")) -> None:
        if not expected or not hmac.compare_digest(x_internal_token.encode(), expected):
            raise HTTPException(status_code=401, detail="unauthorized")

    @app.get("/healthz")
    def healthz() -> dict[str, bool]:
        return {"ok": True}

    @app.post("/internal/agents/{agent_id}/turn", dependencies=[Depends(require_service_token)])
    def turn(agent_id: str, body: TurnRequest) -> dict[str, object]:
        agent = REGISTRY.get(agent_id)
        if agent is None:
            raise HTTPException(status_code=404, detail="unknown agent")
        key = (body.user_id, agent_id, body.session_id)
        try:
            result = run_turn(agent, gateway, body.user_id, sessions.get(key, []), body.message)
        except CapExceeded as cap:
            raise HTTPException(status_code=429, detail="daily AI cap reached") from cap
        sessions[key] = result.history
        return {
            "text": result.text,
            "proposals": result.proposals,
            "refused_tools": result.refused_tools,
        }

    return app


def app_from_env() -> FastAPI:
    from agents_svc.gateway.gemini import GeminiAdapter

    return create_app(Gateway(GeminiAdapter(), Caps.from_env(), InMemoryUsageSink()))
