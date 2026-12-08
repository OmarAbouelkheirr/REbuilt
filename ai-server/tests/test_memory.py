"""Unit tests for SQLite learner memory and prompt rendering (AI-4)."""

from app.agent.memory import LearnerMemory, MemoryStore, render_memory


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
