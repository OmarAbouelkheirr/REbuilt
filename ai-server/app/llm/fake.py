"""Models that need no API key: one scripted for tests, one for running the game locally."""

import json
from collections.abc import AsyncIterator
from typing import Any

from app.llm.provider import Chunk, TextChunk, ToolCall


class ScriptedProvider:
    """Plays back one scripted response per model call, and records every call."""

    def __init__(self, responses: list[list[Chunk]]) -> None:
        self.responses = list(responses)
        self.calls: list[dict[str, Any]] = []

    async def stream(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> AsyncIterator[Chunk]:
        self.calls.append({"messages": [dict(m) for m in messages], "tools": tools})
        if not self.responses:
            raise AssertionError("ScriptedProvider ran out of responses")
        for chunk in self.responses.pop(0):
            yield chunk


class FakeGameProvider:
    """ASSISTANT_MODEL=fake. Asks the game for the current objective, then answers with it.

    Lets the game side (GAME-1) test the whole round trip without a real model.
    """

    async def stream(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> AsyncIterator[Chunk]:
        last = messages[-1]
        if last["role"] == "user" and tools:
            yield TextChunk("Let me check your objective... ")
            yield ToolCall(id="fake_1", name="get_current_objective", args={})
            return
        if last["role"] == "tool":
            data = json.loads(last["content"])
            objective = (data.get("result") or {}).get("objective_text") if data.get("ok") else None
            text = f"(fake model) Your objective: {objective}" if objective else "(fake model) I could not read your objective."
        else:
            text = "(fake model) Hello from HUB."
        for word in text.split(" "):
            yield TextChunk(word + " ")


class FakeSummarizerProvider:
    """Offline summarizer used when ASSISTANT_MODEL=fake (no API key needed)."""

    async def stream(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> AsyncIterator[Chunk]:
        payload = {
            "understood_concepts": ["sequence"],
            "recurring_mistakes": [],
            "chapters": ["Chapter 1"],
            "notes": "Fake summarizer session note.",
        }
        yield TextChunk(json.dumps(payload))
