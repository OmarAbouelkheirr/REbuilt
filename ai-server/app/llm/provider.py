"""Model layer: one small interface over any provider.

A provider streams chunks for one model call: TextChunk pieces as they arrive, then the
ToolCall requests (if any) once the call ends. The agent loop only sees this interface.
"""

import json
import logging
import os
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any, Protocol

log = logging.getLogger(__name__)


@dataclass
class TextChunk:
    text: str


@dataclass
class ToolCall:
    id: str
    name: str
    # None when the model sent arguments that are not valid JSON.
    args: dict[str, Any] | None = field(default_factory=dict)


Chunk = TextChunk | ToolCall


class Provider(Protocol):
    def stream(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> AsyncIterator[Chunk]:
        """Stream one model call. An empty tools list means the model may not call tools."""
        ...


class LiteLLMProvider:
    """Any provider LiteLLM supports, picked by a model string like 'openai/gpt-4o-mini'."""

    def __init__(self, model: str) -> None:
        self.model = model

    async def stream(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> AsyncIterator[Chunk]:
        # Use LiteLLM's bundled price table instead of fetching it from GitHub on import (slow, can hang).
        os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")
        import litellm  # slow import; only load it when a real model is used

        kwargs: dict[str, Any] = {"model": self.model, "messages": messages, "stream": True}
        if tools:
            kwargs["tools"] = tools

        # Tool calls arrive in pieces, keyed by index: the id and name first, the JSON args in parts.
        pending: dict[int, dict[str, str]] = {}
        response = await litellm.acompletion(**kwargs)
        async for chunk in response:
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta
            if getattr(delta, "content", None):
                yield TextChunk(delta.content)
            for tc in getattr(delta, "tool_calls", None) or []:
                slot = pending.setdefault(tc.index, {"id": "", "name": "", "args": ""})
                if tc.id:
                    slot["id"] = tc.id
                if tc.function and tc.function.name:
                    slot["name"] += tc.function.name
                if tc.function and tc.function.arguments:
                    slot["args"] += tc.function.arguments

        for index in sorted(pending):
            slot = pending[index]
            yield ToolCall(id=slot["id"] or f"call_{index}", name=slot["name"], args=_parse_args(slot["args"]))


def _parse_args(raw: str) -> dict[str, Any] | None:
    if not raw.strip():
        return {}
    try:
        value = json.loads(raw)
    except json.JSONDecodeError:
        log.warning("model sent tool arguments that are not JSON")
        return None
    return value if isinstance(value, dict) else None


def make_provider(model: str) -> Provider:
    """'fake' gives a model that needs no key (for running the game against the server)."""
    if model == "fake":
        from app.llm.fake import FakeGameProvider

        return FakeGameProvider()
    if not model:
        raise ValueError("ASSISTANT_MODEL is not set")
    return LiteLLMProvider(model)
