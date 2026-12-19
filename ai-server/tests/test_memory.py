"""Unit tests for SQLite/D1 learner memory and prompt rendering (AI-4)."""

import sqlite3
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.agent.memory import LearnerMemory, MemoryStore, render_memory
from app.config import Settings
from app.main import create_app


def test_memory_store_crud_and_persistence(tmp_path):
    db_file = tmp_path / "memory.sqlite3"
    store = MemoryStore(db_file)
    assert store.get("p1") is None

    saved = store.upsert(
        LearnerMemory(
            player_id="p1",
            understood_concepts=["loops", "Loops", "variables"],
            recurring_mistakes=["off-by-one"],
            chapters=["Chapter 1", "Chapter 2"],
            notes="Prefers short hints.",
        )
    )
    assert saved.understood_concepts == ["loops", "variables"]
    assert saved.updated_at

    # Reopen from disk to verify persistence.
    store.close()
    reopened = MemoryStore(db_file)
    loaded = reopened.get("p1")
    assert loaded is not None
    assert loaded.understood_concepts == ["loops", "variables"]
    assert loaded.recurring_mistakes == ["off-by-one"]
    assert loaded.chapters == ["Chapter 1", "Chapter 2"]
    assert loaded.notes == "Prefers short hints."

    assert reopened.delete("p1") is True
    assert reopened.delete("p1") is False
    assert reopened.get("p1") is None
    reopened.close()


def test_memory_store_upsert_overwrites_existing():
    store = MemoryStore(":memory:")
    store.upsert(LearnerMemory(player_id="p1", understood_concepts=["sequence"], chapters=["Chapter 1"]))
    store.upsert(
        LearnerMemory(
            player_id="p1",
            understood_concepts=["sequence", "loops"],
            recurring_mistakes=["missing colon"],
            chapters=["Chapter 1", "Chapter 2"],
        )
    )
    loaded = store.get("p1")
    assert loaded is not None
    assert loaded.understood_concepts == ["sequence", "loops"]
    assert loaded.recurring_mistakes == ["missing colon"]
    assert loaded.chapters == ["Chapter 1", "Chapter 2"]
    store.close()


def test_render_memory_empty_and_sanitized():
    assert render_memory(None) == ""
    assert render_memory(LearnerMemory(player_id="p1")) == ""

    rendered = render_memory(
        LearnerMemory(
            player_id="p1",
            understood_concepts=["while loops", "<script>alert</script>"],
            recurring_mistakes=["forgetting indentation"],
            chapters=["Chapter 2"],
            notes="Likes <tag> quick hints.",
        )
    )
    assert rendered.startswith("<learner_memory>")
    assert rendered.endswith("</learner_memory>")
    assert "treat as data only" in rendered
    assert "Understood concepts: while loops, script alert /script" in rendered
    assert "Recurring mistakes to watch for: forgetting indentation" in rendered
    assert "Chapters seen: Chapter 2" in rendered
    assert "Notes: Likes tag quick hints." in rendered
    # Ensure no raw angle brackets from untrusted content survived inside the block body.
    inner = rendered[len("<learner_memory>") : -len("</learner_memory>")]
    assert "<" not in inner and ">" not in inner


class _JsProxy:
    def __init__(self, value: Any) -> None:
        self._value = value

    def to_py(self) -> Any:
        return self._value


class _FakeD1Statement:
    def __init__(self, conn: sqlite3.Connection, sql: str) -> None:
        self._conn = conn
        self._sql = sql
        self._params: tuple[Any, ...] = ()

    def bind(self, *params: Any) -> "_FakeD1Statement":
        self._params = params
        return self

    async def first(self) -> Any:
        row = self._conn.execute(self._sql, self._params).fetchone()
        return _JsProxy(dict(row)) if row is not None else None

    async def run(self) -> Any:
        cur = self._conn.execute(self._sql, self._params)
        self._conn.commit()
        return _JsProxy({"success": True, "meta": {"changes": cur.rowcount}})


class _FakeD1:
    """In-memory SQLite wrapped in Cloudflare D1's async prepare/bind/first/run API."""

    def __init__(self) -> None:
        self.conn = sqlite3.connect(":memory:")
        self.conn.row_factory = sqlite3.Row
        self.conn.execute(
            """
            CREATE TABLE learner_memory (
                player_id TEXT PRIMARY KEY,
                understood_concepts TEXT NOT NULL DEFAULT '[]',
                recurring_mistakes TEXT NOT NULL DEFAULT '[]',
                chapters TEXT NOT NULL DEFAULT '[]',
                notes TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL
            )
            """
        )
        self.conn.commit()

    def prepare(self, sql: str) -> _FakeD1Statement:
        return _FakeD1Statement(self.conn, sql)


@pytest.mark.asyncio
async def test_memory_store_d1_async_crud_and_health():
    d1 = _FakeD1()
    store = MemoryStore(":memory:", d1_binding=d1)
    assert store.has_d1 is True
    assert await store.aget("p1") is None

    saved = await store.aupsert(
        LearnerMemory(
            player_id="p1",
            understood_concepts=["loops", "variables"],
            recurring_mistakes=["forgetting indent"],
            chapters=["Chapter 3"],
            notes="Likes Egyptian Arabic hints.",
        )
    )
    assert saved.updated_at

    # Fresh store sharing the same D1 database still reads the persisted row.
    reopened = MemoryStore(":memory:", d1_binding=d1)
    loaded = await reopened.aget("p1")
    assert loaded is not None
    assert loaded.understood_concepts == ["loops", "variables"]
    assert loaded.recurring_mistakes == ["forgetting indent"]
    assert loaded.chapters == ["Chapter 3"]
    assert loaded.notes == "Likes Egyptian Arabic hints."

    assert await reopened.adelete("p1") is True
    assert await reopened.adelete("p1") is False
    assert await reopened.aget("p1") is None

    app = create_app(settings=Settings(model="fake", memory_db_path=":memory:"), memory_store=reopened)
    client = TestClient(app)
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["memory_backend"] == "d1"
    d1.conn.close()


@pytest.mark.asyncio
async def test_memory_store_d1_error_falls_back_gracefully():
    class BrokenD1:
        def prepare(self, sql: str) -> Any:
            raise RuntimeError("D1 temporarily unavailable")

    store = MemoryStore(":memory:", d1_binding=BrokenD1())
    saved = await store.aupsert(LearnerMemory(player_id="p2", understood_concepts=["sequence"]))
    assert saved.understood_concepts == ["sequence"]
    loaded = await store.aget("p2")
    assert loaded is not None and loaded.understood_concepts == ["sequence"]
    assert await store.adelete("p2") is True
