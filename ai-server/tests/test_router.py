"""Unit and integration tests for the hybrid semantic router and specialized HUB modes."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

from app.agent.loop import Agent
from app.agent.prompt import mode_prompt
from app.agent.router import (
    MODE_CONFIGS,
    CloudflareRESTEmbedder,
    SemanticRouter,
    WorkersAIEmbedder,
)
from app.agent.session import Session
from app.agent.tools import tool_names
from app.config import Settings
from app.llm.fake import ScriptedProvider
from app.llm.provider import TextChunk, ToolCall
from app.main import create_app, get_agent, get_router
from app.protocol import TurnContext, UserMessage
from tests.evals.runner import load_scenarios


class FakeKeywordEmbedder:
    """Deterministic 3D embedder for unit tests (axes: [guide, tutor, debugger])."""

    def __init__(self) -> None:
        self.calls: list[list[str]] = []

    async def embed(self, texts: list[str]) -> list[list[float]]:
        self.calls.append(list(texts))
        return [self._vec(t) for t in texts]

    @staticmethod
    def _vec(text: str) -> list[float]:
        low = text.lower()
        guide_hits = sum(
            k in low
            for k in (
                "where",
                "what do i do",
                "skip",
                "hint",
                "map",
                "pump",
                "button",
                "library",
                "hydro farm",
                "فين",
                "تلميح",
                "المكتبة",
                "المفروض",
                "زرار",
            )
        )
        tutor_hits = sum(
            k in low
            for k in (
                "what is",
                "explain",
                "loop",
                "variable",
                "parameter",
                "list",
                "how do i",
                "full code",
                "difference between",
                "يعني إيه",
                "إزاي أعمل",
                "اكتبلي الكود",
                "اشرحلي",
            )
        )
        debug_hits = sum(
            k in low
            for k in (
                "error",
                "bug",
                "crash",
                "won't run",
                "stopped",
                "cart-1",
                "workshop",
                "mistake",
                "غلط",
                "وقف",
                "مش شغال",
                "مش بتتحرك",
                "السطر",
            )
        )
        if guide_hits == tutor_hits == debug_hits == 0:
            return [0.33, 0.33, 0.33]
        return [float(guide_hits), float(tutor_hits), float(debug_hits)]


class BrokenEmbedder:
    async def embed(self, texts: list[str]) -> list[list[float]]:
        raise RuntimeError("cloudflare workers ai outage")


class FakeGame:
    def __init__(self) -> None:
        self.sent: list[Any] = []
        self.tool_calls: list[tuple[str, dict[str, Any]]] = []

    async def send(self, msg: Any) -> None:
        self.sent.append(msg)

    async def call_tool(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        self.tool_calls.append((name, args))
        return {"ok": True, "result": {}}


async def test_rule_fast_paths_skip_embedder() -> None:
    embedder = FakeKeywordEmbedder()
    router = SemanticRouter(embedder=embedder)

    d_guide = await router.route(UserMessage(type="user_message", text="Help!", intent="what_now"))
    d_tutor = await router.route(UserMessage(type="user_message", text="Loops?", intent="explain_concept"))
    d_debug = await router.route(
        UserMessage(
            type="user_message",
            text="Why did this break?",
            context=TurnContext(
                in_code_lesson=True,
                diagnostics=[{"severity": "error", "line": 3, "message": "Unexpected token"}],
            ),
        )
    )

    assert d_guide.mode == "guide" and d_guide.source == "rule"
    assert d_tutor.mode == "tutor" and d_tutor.source == "rule"
    assert d_debug.mode == "debugger" and d_debug.source == "rule"
    assert embedder.calls == []  # Layer 1 never calls the embedder


async def test_semantic_routing_bilingual_and_caches_prototypes() -> None:
    embedder = FakeKeywordEmbedder()
    router = SemanticRouter(embedder=embedder, threshold=0.55)

    r1 = await router.route(
        UserMessage(
            type="user_message",
            text="فين مضخة المياه على الخريطة؟",
            context=TurnContext(in_code_lesson=False),
        )
    )
    r2 = await router.route(
        UserMessage(
            type="user_message",
            text="يعني إيه parameter في الـ function؟",
            context=TurnContext(in_code_lesson=True),
        )
    )
    r3 = await router.route(
        UserMessage(
            type="user_message",
            text="ليه الكود وقف عند السطر ده؟",
            context=TurnContext(in_code_lesson=True),
        )
    )

    assert r1.mode == "guide" and r1.source == "semantic"
    assert r2.mode == "tutor" and r2.source == "semantic"
    assert r3.mode == "debugger" and r3.source == "semantic"
    # 1 batch call for prototypes + 3 single-query calls = 4 calls total
    assert len(embedder.calls) == 4
    assert len(embedder.calls[0]) > 10
    assert embedder.calls[1:] == [
        ["فين مضخة المياه على الخريطة؟"],
        ["يعني إيه parameter في الـ function؟"],
        ["ليه الكود وقف عند السطر ده؟"],
    ]


async def test_outside_code_lesson_never_routes_to_debugger() -> None:
    embedder = FakeKeywordEmbedder()
    router = SemanticRouter(embedder=embedder, threshold=0.55)

    decision = await router.route(
        UserMessage(
            type="user_message",
            text="Why is my Hydro Farm stopped with a bug?",
            context=TurnContext(in_code_lesson=False),
        )
    )
    assert decision.mode != "debugger"


async def test_embedder_failure_fails_open_safely() -> None:
    router = SemanticRouter(embedder=BrokenEmbedder())

    in_lesson = await router.route(
        UserMessage(
            type="user_message",
            text="Something is weird",
            context=TurnContext(in_code_lesson=True),
        )
    )
    outside = await router.route(
        UserMessage(
            type="user_message",
            text="Something is weird",
            context=TurnContext(in_code_lesson=False),
        )
    )

    assert in_lesson.mode == "debugger" and in_lesson.source == "fallback"
    assert outside.mode == "guide" and outside.source == "fallback"


async def test_workers_ai_embedder_parses_binding_response() -> None:
    recorded: list[tuple[str, Any]] = []

    class FakeAI:
        async def run(self, model: str, payload: Any) -> dict[str, Any]:
            recorded.append((model, payload))
            return {"shape": [2, 3], "data": [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]]}

    embedder = WorkersAIEmbedder(FakeAI(), model="@cf/baai/bge-m3")
    vectors = await embedder.embed(["hello", "مرحبا"])

    assert vectors == [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]]
    assert recorded == [("@cf/baai/bge-m3", {"text": ["hello", "مرحبا"]})]


async def test_cloudflare_rest_embedder_posts_to_workers_ai(monkeypatch: Any) -> None:
    captured: list[tuple[str, dict[str, Any], dict[str, str]]] = []

    async def fake_post(url: str, payload: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
        captured.append((url, payload, headers))
        return {"success": True, "result": {"shape": [1, 2], "data": [[0.6, 0.8]]}}

    monkeypatch.setattr("app.llm.http_provider._post_json", fake_post)
    embedder = CloudflareRESTEmbedder("acct-123", "tok-abc", model="@cf/baai/bge-m3")
    vectors = await embedder.embed(["test"])

    assert vectors == [[0.6, 0.8]]
    assert captured == [
        (
            "https://api.cloudflare.com/client/v4/accounts/acct-123/ai/run/@cf/baai/bge-m3",
            {"text": ["test"]},
            {"Authorization": "Bearer tok-abc"},
        )
    ]


async def test_agent_uses_fast_provider_and_mode_tools_for_guide_and_strong_for_debugger() -> None:
    strong = ScriptedProvider([[TextChunk("Check line 3.")]])
    fast = ScriptedProvider([[TextChunk("Click the Hub.")]])
    router = SemanticRouter(embedder=FakeKeywordEmbedder(), threshold=0.55)
    agent = Agent(strong, fast_provider=fast, router=router)

    game = FakeGame()
    await agent.run_turn(
        Session("s-guide"),
        UserMessage(type="user_message", text="What do I do now?", intent="what_now"),
        game.send,
        game.call_tool,
    )
    assert len(fast.calls) == 1 and len(strong.calls) == 0
    fast_tool_names = {t["function"]["name"] for t in fast.calls[0]["tools"]}
    assert fast_tool_names == set(MODE_CONFIGS["guide"].tool_names)
    assert "highlight_code_line" not in fast_tool_names
    # The mode changes per turn, so it rides in the user turn and the system prompt stays cacheable.
    assert "Mode: Guide" not in fast.calls[0]["messages"][0]["content"]
    assert "Mode: Guide" in fast.calls[0]["messages"][-1]["content"]

    await agent.run_turn(
        Session("s-debug"),
        UserMessage(
            type="user_message",
            text="Why is there an error?",
            context=TurnContext(
                in_code_lesson=True,
                diagnostics=[{"severity": "error", "line": 3, "message": "Syntax error"}],
            ),
        ),
        game.send,
        game.call_tool,
    )
    assert len(strong.calls) == 1
    strong_tool_names = {t["function"]["name"] for t in strong.calls[0]["tools"]}
    assert "highlight_code_line" in strong_tool_names
    assert "get_runtime_trace" in strong_tool_names
    assert "Mode: Debugger" in strong.calls[0]["messages"][-1]["content"]


async def test_agent_rejects_disallowed_tool_for_active_mode() -> None:
    fast = ScriptedProvider(
        [
            [ToolCall(id="c1", name="highlight_code_line", args={"line": 1})],
            [TextChunk("Check the objective panel.")],
        ]
    )
    strong = ScriptedProvider([])
    router = SemanticRouter(embedder=None)
    agent = Agent(strong, fast_provider=fast, router=router)

    game = FakeGame()
    await agent.run_turn(
        Session("s-restrict"),
        UserMessage(type="user_message", text="What now?", intent="what_now"),
        game.send,
        game.call_tool,
    )
    assert game.tool_calls == []
    assert "unknown_tool" in fast.calls[1]["messages"][-1]["content"]


def test_mode_configs_reference_only_valid_tools_and_prompts_exist() -> None:
    valid_tools = tool_names()
    for mode, cfg in MODE_CONFIGS.items():
        assert cfg.tool_names <= valid_tools, f"invalid tools in mode {mode}: {cfg.tool_names - valid_tools}"
        prompt = mode_prompt(mode)
        assert prompt.strip()


async def test_all_eval_scenarios_keep_required_tools_accessible_when_routed() -> None:
    """Ensure the router never hides a tool required by any of the 25 eval scenarios."""
    router = SemanticRouter(embedder=FakeKeywordEmbedder(), threshold=0.55)
    for scenario in load_scenarios():
        ctx_data = scenario.get("context")
        ctx = TurnContext.model_validate(ctx_data) if ctx_data is not None else None
        msg = UserMessage(
            type="user_message",
            text=scenario["question"],
            intent=scenario.get("intent"),
            context=ctx,
        )
        decision = await router.route(msg)
        allowed = MODE_CONFIGS[decision.mode].tool_names
        expect = scenario.get("expect", {})
        for req in expect.get("must_call_all", []):
            assert req in allowed, f"{scenario['id']} routed to {decision.mode}, missing required tool {req}"
        must_any = expect.get("must_call_any", [])
        if must_any:
            assert any(t in allowed for t in must_any), (
                f"{scenario['id']} routed to {decision.mode}, none of {must_any} allowed"
            )


def test_create_app_binds_workers_ai_embedder_into_router() -> None:
    fake_ai = SimpleNamespace(run=lambda *a, **kw: None)
    app = create_app(
        Settings(model="test-model", router_enabled=True, memory_db_path=":memory:"),
        ai_binding=fake_ai,
    )
    router = get_router(app)
    assert router is not None
    assert isinstance(router.embedder, WorkersAIEmbedder)
    assert router.embedder.ai is fake_ai


def test_health_reports_router_enabled_and_websocket_routes_end_to_end() -> None:
    strong = ScriptedProvider([[TextChunk("Strong reply")]])
    fast = ScriptedProvider([[TextChunk("Fast reply")]])
    router = SemanticRouter(embedder=FakeKeywordEmbedder(), threshold=0.55)
    app = create_app(
        Settings(model="test-strong", fast_model="test-fast", router_enabled=True, memory_db_path=":memory:"),
        provider=strong,
        fast_provider=fast,
        router=router,
    )
    client = TestClient(app)
    health = client.get("/health").json()
    assert health["ok"] is True
    assert health["router_enabled"] is True

    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "hello", "session_id": "s-ws", "locale": "en", "protocol_version": 1})
        ws.send_json({"type": "user_message", "text": "What do I do now?", "intent": "what_now"})
        msgs = []
        while True:
            m = ws.receive_json()
            msgs.append(m)
            if m["type"] in ("assistant_done", "error"):
                break
        assert "".join(m["text"] for m in msgs if m["type"] == "assistant_delta") == "Fast reply"
        assert len(fast.calls) == 1 and len(strong.calls) == 0


async def test_worker_asgi_wires_ai_binding_from_scope(monkeypatch: Any) -> None:
    import importlib
    import sys

    fake_workers = SimpleNamespace(asgi=SimpleNamespace(entrypoint=lambda app: app))
    monkeypatch.setitem(sys.modules, "workers", fake_workers)
    monkeypatch.delitem(sys.modules, "worker", raising=False)
    monkeypatch.setenv("ASSISTANT_MODEL", "fake")
    monkeypatch.setenv("ASSISTANT_ROUTER_ENABLED", "true")
    worker = importlib.import_module("worker")

    fake_ai = SimpleNamespace(run=lambda *a, **kw: None)
    app = create_app(
        Settings(model="fake", router_enabled=True, memory_db_path=":memory:"),
    )
    called: list[bool] = []

    class _DummyApp:
        def __init__(self, state: Any) -> None:
            self.state = state

        async def __call__(self, scope: dict[str, Any], receive: object, send: object) -> None:
            called.append(True)

    middleware = worker._EnvASGI(_DummyApp(app.state))
    env = SimpleNamespace(AI=fake_ai, ASSISTANT_MODEL="fake", ASSISTANT_ROUTER_ENABLED="true")
    await middleware({"env": env}, None, None)

    assert called == [True]
    assert app.state.ai_binding is fake_ai
    # Verify get_agent builds cleanly with fake model without touching network
    agent = get_agent(app)
    assert agent is not None
