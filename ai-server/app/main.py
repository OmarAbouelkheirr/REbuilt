"""FastAPI app with the WebSocket endpoint for the game.

Run locally from ai-server/:  uv run uvicorn app.main:app --port 8787
"""

import asyncio
import contextlib
import logging
import os
import uuid
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, ValidationError

from app.agent.guard import ReplyGuard
from app.agent.loop import Agent
from app.agent.memory import MemoryStore
from app.agent.parent_report import write_parent_paragraph
from app.agent.settler_line import SettlerLineRequest, write_settler_line
from app.agent.router import CloudflareRESTEmbedder, Embedder, SemanticRouter, WorkersAIEmbedder
from app.agent.session import Session, SessionStore
from app.agent.summarizer import Summarizer
from app.config import Settings, get_settings
from app.llm.fake import FakeSummarizerProvider
from app.llm.live_tokens import Tone, create_live_token
from app.llm.provider import Provider, make_provider
from app.protocol import (
    PROTOCOL_VERSION,
    Cancel,
    ClientMessage,
    ErrorMessage,
    ForgetMe,
    Hello,
    MemoryCleared,
    ServerMessage,
    ToolRequest,
    ToolResult,
    UserMessage,
)

log = logging.getLogger(__name__)
_app_logger = logging.getLogger("app")
if not _app_logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(levelname)s: %(name)s: %(message)s"))
    _app_logger.addHandler(_handler)
    _app_logger.setLevel(logging.INFO)
_client_message = TypeAdapter(ClientMessage)


class LiveTokenIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    purpose: Literal["listen", "speak"]
    tone: Tone = "neutral"
    # 0 for the first model; the client asks for the next one when a session is out of quota.
    attempt: int = Field(default=0, ge=0, le=5)


class ParentReportIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    player_id: str = Field(min_length=1, max_length=128)
    summary: dict[str, Any]


class Connection:
    """One game socket. Reads messages while a turn runs as a separate task."""

    def __init__(self, ws: WebSocket, app: FastAPI) -> None:
        self.ws = ws
        self.app = app
        self.settings: Settings = app.state.settings
        self.session: Session | None = None
        self.turn: asyncio.Task[None] | None = None
        self.pending: dict[str, asyncio.Future[dict[str, Any]]] = {}
        self._send_lock = asyncio.Lock()

    async def send(self, msg: ServerMessage) -> None:
        async with self._send_lock:
            await self.ws.send_json(msg.model_dump(exclude_none=True))

    async def call_tool(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        req_id = uuid.uuid4().hex
        future: asyncio.Future[dict[str, Any]] = asyncio.get_running_loop().create_future()
        self.pending[req_id] = future
        try:
            await self.send(ToolRequest(id=req_id, name=name, args=args))
            return await asyncio.wait_for(future, self.settings.tool_timeout_s)
        except asyncio.TimeoutError:
            return {"ok": False, "error": "timeout"}
        finally:
            self.pending.pop(req_id, None)

    async def run(self) -> None:
        try:
            while True:
                raw = await self.ws.receive_json()
                try:
                    msg = _client_message.validate_python(raw)
                except ValidationError as exc:
                    await self.send(ErrorMessage(code="bad_message", message=str(exc.errors()[0]["msg"])))
                    continue
                if not await self.handle(msg):
                    return
        except WebSocketDisconnect:
            pass
        finally:
            await self.cancel_turn()
            task = self._schedule_summary()
            if task is not None and self.app.state.memory_store.has_d1:
                # On Cloudflare Workers, finish persisting the summary to D1 before the disconnected WS request exits.
                with contextlib.suppress(asyncio.TimeoutError, asyncio.CancelledError, Exception):
                    await asyncio.wait_for(task, timeout=10.0)

    async def handle(self, msg: Any) -> bool:
        """Returns False when the socket should close."""
        if isinstance(msg, Hello):
            if msg.protocol_version != PROTOCOL_VERSION:
                await self.send(ErrorMessage(code="protocol_mismatch", message=f"server speaks protocol {PROTOCOL_VERSION}"))
                await self.ws.close()
                return False
            memory = (
                await self.app.state.memory_store.aget(msg.player_id)
                if msg.player_id
                else None
            )
            self.session = self.app.state.sessions.get(
                msg.session_id,
                msg.locale,
                msg.profile,
                player_id=msg.player_id,
                memory=memory,
            )
        elif isinstance(msg, UserMessage):
            await self.start_turn(msg)
        elif isinstance(msg, ToolResult):
            future = self.pending.get(msg.id)
            if future is not None and not future.done():
                future.set_result({"ok": True, "result": msg.result} if msg.ok else {"ok": False, "error": msg.error or "error"})
        elif isinstance(msg, ForgetMe):
            await self.handle_forget_me()
        elif isinstance(msg, Cancel):
            await self.cancel_turn()
        return True

    async def handle_forget_me(self) -> None:
        if self.session is None:
            await self.send(ErrorMessage(code="no_hello", message="send hello first"))
            return
        await self.cancel_turn()
        player_id = self.session.player_id
        if player_id:
            await cancel_summary_task(self.app, player_id)
            await self.app.state.memory_store.adelete(player_id)
        self.session.memory = None
        self.session.history.clear()
        self.session.player_code.clear()
        self.session.needs_summary = False
        await self.send(MemoryCleared())

    def _schedule_summary(self) -> asyncio.Task[Any] | None:
        session = self.session
        if session is None or not session.player_id or not session.needs_summary or not session.history:
            return None
        summarizer = get_summarizer(self.app)
        if summarizer is None:
            return None
        player_id = session.player_id
        history_snapshot = [dict(m) for m in session.history]
        session.needs_summary = False
        return schedule_summary_task(self.app, player_id, history_snapshot, summarizer)

    async def start_turn(self, msg: UserMessage) -> None:
        if self.session is None:
            await self.send(ErrorMessage(code="no_hello", message="send hello first"))
            return
        try:
            agent = get_agent(self.app)
        except ValueError as exc:
            await self.send(ErrorMessage(code="no_model", message=f"{exc}. Set it in ai-server/.env"))
            return
        await self.cancel_turn()  # a new question replaces a running answer
        self.turn = asyncio.create_task(agent.run_turn(self.session, msg, self.send, self.call_tool))

    async def cancel_turn(self) -> None:
        if self.turn is not None and not self.turn.done():
            self.turn.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self.turn
        self.turn = None
        for future in self.pending.values():
            future.cancel()
        self.pending.clear()


def get_router(app: FastAPI) -> SemanticRouter | None:
    if app.state.router is not None:
        return app.state.router
    settings = app.state.settings
    if not settings.router_enabled:
        return None
    embedder: Embedder | None = None
    ai_binding = getattr(app.state, "ai_binding", None)
    if ai_binding is not None:
        embedder = WorkersAIEmbedder(ai_binding, model=settings.router_model)
    else:
        account_id = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
        api_token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
        if account_id and api_token:
            embedder = CloudflareRESTEmbedder(account_id, api_token, model=settings.router_model)
    app.state.router = SemanticRouter(
        embedder=embedder,
        threshold=settings.router_threshold,
        prototype_cache=app.state.router_prototype_cache,
    )
    return app.state.router


def get_agent(app: FastAPI) -> Agent:
    if app.state.agent is None:
        settings = app.state.settings
        fallbacks = settings.fallback_list()
        provider = app.state.provider or make_provider(settings.model, fallbacks)
        fast_provider = app.state.fast_provider
        if (
            fast_provider is None
            and app.state.provider is None
            and settings.fast_model
            and settings.fast_model != settings.model
            and settings.model != "fake"
        ):
            fast_provider = make_provider(settings.fast_model, fallbacks)
        guard = app.state.guard
        if guard is None and app.state.provider is None and settings.guard_model and settings.model != "fake":
            guard_provider = make_provider(settings.guard_model, fallbacks)
            guard = ReplyGuard(guard_provider)
        router = app.state.router
        if router is None and app.state.provider is None and settings.router_enabled and settings.model != "fake":
            router = get_router(app)
        app.state.agent = Agent(
            provider,
            max_tool_calls=settings.max_tool_calls,
            guard=guard,
            router=router,
            fast_provider=fast_provider,
            ui_markers=settings.ui_markers,
        )
    return app.state.agent


def get_summarizer(app: FastAPI) -> Summarizer | None:
    if app.state.summarizer is not None:
        return app.state.summarizer
    provider = app.state.summarizer_provider
    if provider is None:
        model_name = app.state.settings.summarizer_model or app.state.settings.model
        if not model_name:
            return None
        provider = FakeSummarizerProvider() if model_name == "fake" else make_provider(model_name)
    app.state.summarizer = Summarizer(provider, app.state.memory_store)
    return app.state.summarizer


def schedule_summary_task(
    app: FastAPI,
    player_id: str,
    history: list[dict[str, Any]],
    summarizer: Summarizer,
) -> asyncio.Task[Any]:
    previous: asyncio.Task[Any] | None = app.state.summary_tasks.get(player_id)

    async def _run() -> None:
        if previous is not None and not previous.done():
            with contextlib.suppress(Exception, asyncio.CancelledError):
                await previous
        await summarizer.summarize(player_id, history)

    task = asyncio.create_task(_run())
    app.state.summary_tasks[player_id] = task

    def _cleanup(done: asyncio.Task[Any]) -> None:
        if app.state.summary_tasks.get(player_id) is done:
            app.state.summary_tasks.pop(player_id, None)

    task.add_done_callback(_cleanup)
    return task


async def cancel_summary_task(app: FastAPI, player_id: str) -> None:
    task: asyncio.Task[Any] | None = app.state.summary_tasks.pop(player_id, None)
    if task is not None and not task.done():
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


def create_app(
    settings: Settings | None = None,
    provider: Provider | None = None,
    summarizer_provider: Provider | None = None,
    memory_store: MemoryStore | None = None,
    guard: ReplyGuard | None = None,
    fast_provider: Provider | None = None,
    router: SemanticRouter | None = None,
    ai_binding: Any = None,
) -> FastAPI:
    app = FastAPI(title="REBOOT AI server")
    app.state.settings = settings or get_settings()
    app.state.provider = provider
    app.state.fast_provider = fast_provider
    app.state.summarizer_provider = summarizer_provider
    app.state.guard = guard
    app.state.router = router
    app.state.router_prototype_cache: dict[str, Any] = {}
    app.state.ai_binding = ai_binding
    app.state.agent = None
    app.state.summarizer = None
    app.state.sessions = SessionStore()
    app.state.memory_store = memory_store or MemoryStore(app.state.settings.memory_db_path)
    app.state.summary_tasks: dict[str, asyncio.Task[Any]] = {}
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=(
            r"https?://(localhost|127\.0\.0\.1)(:\d+)?$"
            r"|^https://reboot-game\.3mora-tech\.workers\.dev$"
        ),
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.get("/health")
    async def health() -> dict[str, object]:
        store: MemoryStore = app.state.memory_store
        memory_backend = "d1" if store.has_d1 else ("memory" if store.db_path == ":memory:" else "sqlite")
        return {
            "ok": True,
            "protocol_version": PROTOCOL_VERSION,
            "model_configured": bool(app.state.settings.model),
            "router_enabled": bool(app.state.settings.router_enabled),
            "memory_backend": memory_backend,
        }

    @app.post("/api/parent-report")
    async def parent_report(body: ParentReportIn) -> dict[str, object]:
        """Structured stats in, a short Arabic note out. Chat text is rejected by the schema."""
        player_id = body.player_id.strip()
        if not player_id:
            raise HTTPException(status_code=422, detail="player_id required")
        memory = await app.state.memory_store.aget(player_id)
        provider = app.state.provider
        if provider is None:
            model_name = app.state.settings.model
            if not model_name:
                raise HTTPException(status_code=503, detail="no model configured")
            try:
                provider = make_provider(model_name, app.state.settings.fallback_list())
            except ValueError as exc:
                raise HTTPException(status_code=503, detail=str(exc)) from exc
        try:
            paragraph = await write_parent_paragraph(provider, body.summary, memory)
        except ValueError as exc:
            raise HTTPException(status_code=413, detail=str(exc)) from exc
        except Exception as exc:
            log.warning("parent report paragraph failed: %s", exc)
            raise HTTPException(status_code=503, detail="parent report unavailable") from exc
        return {
            "paragraph_ar": paragraph,
            "recurring_mistakes": list(memory.recurring_mistakes) if memory else [],
            "understood_concepts": list(memory.understood_concepts) if memory else [],
        }

    @app.post("/api/settler-line")
    async def settler_line(body: SettlerLineRequest) -> dict[str, object]:
        """Generates a short in-character settler announcement and validates required terms."""
        provider = app.state.provider or app.state.fast_provider
        if provider is None:
            model_name = app.state.settings.fast_model or app.state.settings.model
            if not model_name:
                raise HTTPException(status_code=503, detail="no model configured")
            try:
                provider = make_provider(model_name, app.state.settings.fallback_list())
            except ValueError as exc:
                raise HTTPException(status_code=503, detail=str(exc)) from exc
        try:
            return await write_settler_line(provider, body)
        except Exception as exc:
            log.warning("settler line generation failed: %s", exc)
            raise HTTPException(status_code=503, detail="settler line unavailable") from exc

    @app.post("/api/live-token")
    async def live_token(body: LiveTokenIn) -> dict[str, object]:
        """A one-session Gemini Live token for HUB voice chat, locked to one model and setup."""
        settings: Settings = app.state.settings
        models = settings.live_models(body.purpose)
        if body.attempt >= len(models):
            raise HTTPException(status_code=404, detail="no more live models")
        try:
            return await create_live_token(body.purpose, models, settings.live_voice, body.attempt, tone=body.tone)
        except Exception as exc:
            log.warning("live token failed: %s", exc)
            raise HTTPException(status_code=503, detail="voice unavailable") from exc

    @app.websocket("/ws")
    async def ws_endpoint(ws: WebSocket) -> None:
        await ws.accept()
        await Connection(ws, app).run()

    return app


app = create_app()
