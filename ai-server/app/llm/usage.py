"""Token accounting. Providers call record() after each model call; the agent loop opens a
per-turn tally with start_turn() and logs the totals with the turn summary."""

from __future__ import annotations

import logging
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Any

log = logging.getLogger(__name__)
_uvicorn_log = logging.getLogger("uvicorn.error")


@dataclass
class Usage:
    prompt: int = 0
    cached: int = 0
    thoughts: int = 0
    output: int = 0
    calls: int = 0

    def add(self, other: "Usage") -> None:
        self.prompt += other.prompt
        self.cached += other.cached
        self.thoughts += other.thoughts
        self.output += other.output
        self.calls += other.calls

    def describe(self) -> str:
        return f"prompt={self.prompt} cached={self.cached} thoughts={self.thoughts} output={self.output}"


_turn: ContextVar[Usage | None] = ContextVar("turn_usage", default=None)


def start_turn() -> Usage:
    """Open a fresh tally for this task (and the tasks it starts, which copy the context)."""
    tally = Usage()
    _turn.set(tally)
    return tally


def record(model: str, usage: Usage) -> None:
    usage.calls = 1
    line = f"llm usage: model={model} {usage.describe()}"
    log.info(line)
    _uvicorn_log.info(line)
    tally = _turn.get()
    if tally is not None:
        tally.add(usage)


def _int(value: Any) -> int:
    return value if isinstance(value, int) else 0


def from_gemini(meta: dict[str, Any] | None) -> Usage | None:
    """Gemini usageMetadata: promptTokenCount includes cached tokens; thoughts are billed as output."""
    if not isinstance(meta, dict):
        return None
    return Usage(
        prompt=_int(meta.get("promptTokenCount")),
        cached=_int(meta.get("cachedContentTokenCount")),
        thoughts=_int(meta.get("thoughtsTokenCount")),
        output=_int(meta.get("candidatesTokenCount")),
    )


def from_openai(usage: Any) -> Usage | None:
    """OpenAI-style usage, as a dict (Groq HTTP) or an object (LiteLLM)."""
    if usage is None:
        return None

    def get(obj: Any, key: str) -> Any:
        return obj.get(key) if isinstance(obj, dict) else getattr(obj, key, None)

    prompt_details = get(usage, "prompt_tokens_details")
    completion_details = get(usage, "completion_tokens_details")
    thoughts = _int(get(completion_details, "reasoning_tokens")) if completion_details is not None else 0
    completion = _int(get(usage, "completion_tokens"))
    return Usage(
        prompt=_int(get(usage, "prompt_tokens")),
        cached=_int(get(prompt_details, "cached_tokens")) if prompt_details is not None else 0,
        thoughts=thoughts,
        # completion_tokens includes reasoning tokens; keep output as the visible part.
        output=max(completion - thoughts, 0),
    )
