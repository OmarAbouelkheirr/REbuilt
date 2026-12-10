from fastapi.testclient import TestClient

from app.agent.memory import LearnerMemory, MemoryStore
from app.config import Settings
from app.llm.fake import FakeGameProvider, ScriptedProvider
from app.llm.provider import TextChunk
from app.main import create_app


def test_parent_report_merges_memory_and_accepts_localhost():
    store = MemoryStore(":memory:")
    store.upsert(
        LearnerMemory(
            player_id="player-1",
            understood_concepts=["loops"],
            recurring_mistakes=["forgetting indentation"],
        )
    )
    app = create_app(
        Settings(model="fake", memory_db_path=":memory:"),
        FakeGameProvider(),
        memory_store=store,
    )
    response = TestClient(app).post(
        "/api/parent-report",
        json={"player_id": "player-1", "summary": {"fixed_solo": 2, "chapter": "4"}},
        headers={"Origin": "http://localhost:5173"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["understood_concepts"] == ["loops"]
    assert body["recurring_mistakes"] == ["forgetting indentation"]
    assert body["paragraph_ar"]
    assert "forgetting indentation" not in body["paragraph_ar"]
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_parent_report_returns_scripted_arabic_and_rejects_chat_text():
    provider = ScriptedProvider([[TextChunk("سلمى بتكمّل لوحدها وبتصلح الغلط بهدوء.")]])
    client = TestClient(
        create_app(Settings(model="test", memory_db_path=":memory:"), provider)
    )
    ok = client.post(
        "/api/parent-report",
        json={"player_id": "p2", "summary": {"fixed_solo": 1, "skills": [{"id": "loops", "level": "learned"}]}},
    )
    assert ok.status_code == 200
    assert ok.json()["paragraph_ar"] == "سلمى بتكمّل لوحدها وبتصلح الغلط بهدوء."
    assert ok.json()["recurring_mistakes"] == []
    sent = provider.calls[0]["messages"]
    assert "parent" in sent[0]["content"].lower() or "ولي" in sent[0]["content"] or "Arabic" in sent[0]["content"]
    assert "fixed_solo" in sent[1]["content"]

    rejected = client.post(
        "/api/parent-report",
        json={"player_id": "p2", "summary": {"fixed_solo": 1}, "chat": "secret words from the child"},
    )
    assert rejected.status_code == 422


def test_parent_report_without_a_model_is_unavailable():
    app = create_app(Settings(model="", memory_db_path=":memory:"))
    response = TestClient(app).post("/api/parent-report", json={"player_id": "p3", "summary": {}})
    assert response.status_code == 503
