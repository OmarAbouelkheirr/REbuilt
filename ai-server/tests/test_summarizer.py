"""Unit tests for the background learner memory summarizer (AI-4)."""

import json

from app.agent.memory import LearnerMemory, MemoryStore
from app.agent.summarizer import Summarizer, format_transcript, parse_summary_json
from app.llm.fake import ScriptedProvider
from app.llm.provider import TextChunk


def test_format_transcript_extracts_player_and_hub_turns():
    history = [
        {
            "role": "user",
            "content": (
                '<game_context>\n{"objective": "Fix Cart-1 loop", "in_code_lesson": true}\n</game_context>\n'
                "<reply_language>English</reply_language>\n"
                "<player_message>\nWhy does it stop early?\n</player_message>"
            ),
        },
        {"role": "assistant", "content": None, "tool_calls": [{"id": "1", "type": "function"}]},
        {"role": "tool", "tool_call_id": "1", "content": '{"ok": true}'},
        {"role": "assistant", "content": "Check the number in your repeat line."},
    ]
    transcript = format_transcript(history)
    assert "Fix Cart-1 loop" in transcript
    assert "Why does it stop early?" in transcript
    assert "HUB: Check the number in your repeat line." in transcript
    assert "<reply_language>" not in transcript


def test_format_transcript_ignores_incomplete_history():
    assert format_transcript([]) == ""
    assert format_transcript([{"role": "user", "content": "hello"}]) == ""
    assert (
        format_transcript(
            [
                {"role": "user", "content": "hello"},
                {"role": "assistant", "content": "[reply cancelled by the player]"},
            ]
        )
        == ""
    )


def test_parse_summary_json_handles_fenced_and_invalid():
    fenced = '```json\n{"understood_concepts": ["loops"], "recurring_mistakes": [], "chapters": ["Chapter 1"], "notes": "Good"}\n```'
    parsed = parse_summary_json(fenced, "p1")
    assert parsed is not None
    assert parsed.understood_concepts == ["loops"]
    assert parsed.chapters == ["Chapter 1"]

    assert parse_summary_json("not json at all", "p1") is None
    assert parse_summary_json("[]", "p1") is None


async def test_summarizer_merges_with_existing_memory():
    store = MemoryStore(":memory:")
    store.upsert(
        LearnerMemory(
            player_id="p1",
            understood_concepts=["sequence"],
            recurring_mistakes=["missing colon"],
            chapters=["Chapter 1"],
        )
    )
    updated_payload = {
        "understood_concepts": ["sequence", "repeat loops"],
        "recurring_mistakes": ["off-by-one"],
        "chapters": ["Chapter 1", "Chapter 2"],
        "notes": "Understands loops now.",
    }
    provider = ScriptedProvider([[TextChunk(json.dumps(updated_payload))]])
    summarizer = Summarizer(provider, store)

    history = [
        {"role": "user", "content": "<player_message>\nGot the loop working!\n</player_message>"},
        {"role": "assistant", "content": "Nice work! Your repeat count matches now."},
    ]
    result = await summarizer.summarize("p1", history)
    assert result is not None
    assert result.understood_concepts == ["sequence", "repeat loops"]
    assert result.recurring_mistakes == ["off-by-one"]
    assert result.chapters == ["Chapter 1", "Chapter 2"]

    # Verify the existing memory was passed to the summarizer model.
    assert len(provider.calls) == 1
    assert "missing colon" in provider.calls[0]["messages"][1]["content"]
    assert store.get("p1").understood_concepts == ["sequence", "repeat loops"]
    store.close()


async def test_summarizer_handles_provider_failure_without_corrupting_memory():
    store = MemoryStore(":memory:")
    store.upsert(LearnerMemory(player_id="p1", understood_concepts=["sequence"]))

    class BrokenProvider:
        async def stream(self, messages, tools):
            raise RuntimeError("boom")
            yield  # pragma: no cover

    summarizer = Summarizer(BrokenProvider(), store)
    history = [
        {"role": "user", "content": "hello"},
        {"role": "assistant", "content": "hi there"},
    ]
    assert await summarizer.summarize("p1", history) is None
    assert store.get("p1").understood_concepts == ["sequence"]
    store.close()
