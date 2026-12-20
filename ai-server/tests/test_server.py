from fastapi.testclient import TestClient

from app.config import Settings
from app.llm.fake import FakeGameProvider, ScriptedProvider
from app.llm.provider import TextChunk, ToolCall
from app.main import create_app

HELLO = {"type": "hello", "session_id": "s1", "locale": "en", "protocol_version": 1}
ASK = {"type": "user_message", "text": "what now?"}


def client_for(provider, summarizer_provider=None, **settings):
    settings.setdefault("memory_db_path", ":memory:")
    return TestClient(create_app(Settings(model="test", **settings), provider, summarizer_provider=summarizer_provider))


def read_until_done(ws):
    out = []
    while True:
        m = ws.receive_json()
        out.append(m)
        if m["type"] in ("assistant_done", "error"):
            return out


def test_health():
    r = client_for(ScriptedProvider([])).get("/health")
    assert r.status_code == 200
    assert r.json()["ok"] is True


def test_full_round_trip_with_tool():
    provider = ScriptedProvider(
        [[ToolCall(id="c1", name="get_current_objective", args={})], [TextChunk("Count your trips!")]]
    )
    with client_for(provider).websocket_connect("/ws") as ws:
        ws.send_json(HELLO)
        ws.send_json(ASK)
        req = ws.receive_json()
        assert req["type"] == "tool_request" and req["name"] == "get_current_objective"
        ws.send_json({"type": "tool_result", "id": req["id"], "ok": True, "result": {"objective_text": "x"}})
        out = read_until_done(ws)
        assert "".join(m["text"] for m in out if m["type"] == "assistant_delta") == "Count your trips!"
        assert out[-1]["type"] == "assistant_done"


def test_tool_timeout_is_reported_to_model():
    provider = ScriptedProvider([[ToolCall(id="c1", name="get_world_summary", args={})], [TextChunk("ok")]])
    with client_for(provider, tool_timeout_s=0.1).websocket_connect("/ws") as ws:
        ws.send_json(HELLO)
        ws.send_json(ASK)
        assert ws.receive_json()["type"] == "tool_request"  # never answered
        assert read_until_done(ws)[-1]["type"] == "assistant_done"
    assert '"timeout"' in provider.calls[1]["messages"][-1]["content"]


def test_user_message_before_hello_is_rejected():
    with client_for(ScriptedProvider([])).websocket_connect("/ws") as ws:
        ws.send_json(ASK)
        assert ws.receive_json()["code"] == "no_hello"


def test_missing_model_is_reported():
    app = create_app(Settings(model="", memory_db_path=":memory:"))
    with TestClient(app).websocket_connect("/ws") as ws:
        ws.send_json(HELLO)
        ws.send_json(ASK)
        assert ws.receive_json()["code"] == "no_model"


def test_session_survives_reconnect():
    provider = ScriptedProvider([[TextChunk("first")], [TextChunk("second")]])
    client = client_for(provider)
    with client.websocket_connect("/ws") as ws:
        ws.send_json(HELLO)
        ws.send_json({"type": "user_message", "text": "remember me"})
        read_until_done(ws)
    with client.websocket_connect("/ws") as ws:
        ws.send_json(HELLO)
        ws.send_json(ASK)
        read_until_done(ws)
    contents = [m.get("content") or "" for m in provider.calls[1]["messages"]]
    assert any("remember me" in c for c in contents)


def test_bad_message_returns_error_without_closing():
    with client_for(ScriptedProvider([[TextChunk("ok")]])).websocket_connect("/ws") as ws:
        ws.send_json({"type": "nope"})
        assert ws.receive_json()["code"] == "bad_message"
        ws.send_json(HELLO)
        ws.send_json(ASK)
        assert read_until_done(ws)[-1]["type"] == "assistant_done"


def test_protocol_mismatch_closes():
    with client_for(ScriptedProvider([])).websocket_connect("/ws") as ws:
        ws.send_json({**HELLO, "protocol_version": 99})
        assert ws.receive_json()["code"] == "protocol_mismatch"


def test_fake_game_model_end_to_end():
    with client_for(FakeGameProvider()).websocket_connect("/ws") as ws:
        ws.send_json(HELLO)
        ws.send_json(ASK)
        m = ws.receive_json()
        while m["type"] != "tool_request":
            m = ws.receive_json()
        ws.send_json({"type": "tool_result", "id": m["id"], "ok": True, "result": {"objective_text": "Fix Cart-1"}})
        out = read_until_done(ws)
        assert "Fix Cart-1" in "".join(x.get("text", "") for x in out)


def test_background_summary_saved_and_loaded_in_next_session():
    import json

    summary_json = json.dumps(
        {
            "understood_concepts": ["repeat loops"],
            "recurring_mistakes": ["off-by-one"],
            "chapters": ["Chapter 1"],
            "notes": "Quick learner.",
        }
    )
    provider = ScriptedProvider([[TextChunk("Try checking line 2.")], [TextChunk("Welcome back!")]])
    summarizer_provider = ScriptedProvider([[TextChunk(summary_json)]])
    # One client context keeps one event loop, so the background summary task is not cancelled on disconnect.
    with client_for(provider, summarizer_provider=summarizer_provider) as client:

        # First session: chat and disconnect -> triggers background summarizer.
        with client.websocket_connect("/ws") as ws:
            ws.send_json({**HELLO, "session_id": "s1", "player_id": "player-42"})
            ws.send_json({"type": "user_message", "text": "Why does my loop run twice?"})
            assert read_until_done(ws)[-1]["type"] == "assistant_done"

        import time

        deadline = time.monotonic() + 2.0
        while client.app.state.memory_store.get("player-42") is None and time.monotonic() < deadline:
            time.sleep(0.02)
        assert len(summarizer_provider.calls) == 1
        stored = client.app.state.memory_store.get("player-42")
        assert stored is not None
        assert stored.understood_concepts == ["repeat loops"]

        # Second session (new session_id, same player_id): memory is injected into the system prompt.
        with client.websocket_connect("/ws") as ws:
            ws.send_json({**HELLO, "session_id": "s2", "player_id": "player-42"})
            ws.send_json(ASK)
            assert read_until_done(ws)[-1]["type"] == "assistant_done"

        second_system = provider.calls[1]["messages"][0]["content"]
        assert "<learner_memory>" in second_system
        assert "repeat loops" in second_system
        assert "off-by-one" in second_system


def test_forget_me_clears_memory_and_prevents_resummarization():
    from app.agent.memory import LearnerMemory

    provider = ScriptedProvider([[TextChunk("Got it!")]])
    summarizer_provider = ScriptedProvider([])
    client = client_for(provider, summarizer_provider=summarizer_provider)
    client.app.state.memory_store.upsert(
        LearnerMemory(player_id="player-99", understood_concepts=["variables"], chapters=["Chapter 1"])
    )

    with client.websocket_connect("/ws") as ws:
        ws.send_json({**HELLO, "session_id": "s1", "player_id": "player-99"})
        ws.send_json(ASK)
        assert read_until_done(ws)[-1]["type"] == "assistant_done"
        ws.send_json({"type": "forget_me"})
        assert ws.receive_json() == {"type": "memory_cleared"}

    assert client.app.state.memory_store.get("player-99") is None
    assert len(summarizer_provider.calls) == 0


def test_forget_me_before_hello_is_rejected():
    with client_for(ScriptedProvider([])).websocket_connect("/ws") as ws:
        ws.send_json({"type": "forget_me"})
        assert ws.receive_json()["code"] == "no_hello"
