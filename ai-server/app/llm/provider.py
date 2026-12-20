"""Model layer: one small interface over any provider.

A provider streams chunks for one model call: TextChunk pieces as they arrive, then the
ToolCall requests (if any) once the call ends. The agent loop only sees this interface.
"""

import json
import logging
import os
import re
import time
from collections.abc import AsyncIterator, Sequence
from dataclasses import dataclass, field
from typing import Any, Protocol

from app.llm.usage import from_openai, record

log = logging.getLogger(__name__)
_uvicorn_log = logging.getLogger("uvicorn.error")
_RETRY_AFTER_RE = re.compile(r"try again in\s+((?:\d+(?:\.\d+)?(?:ms|s|m|h))+)", re.IGNORECASE)
_DURATION_PART_RE = re.compile(r"(\d+(?:\.\d+)?)(ms|s|m|h)")
DEFAULT_RATE_LIMIT_COOLDOWN_S = 45.0
MAX_COOLDOWN_S = 120.0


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
        if self.model.startswith("groq/"):
            from app.llm.keys import groq_key_order

            keys: list[str | None] = list(groq_key_order())
        elif self.model.startswith("gemini/"):
            from app.llm.keys import gemini_key_order

            keys = list(gemini_key_order())
        else:
            keys = [None]
        last_error: Exception | None = None
        for index, key in enumerate(keys):
            emitted = False
            try:
                async for chunk in self._stream_one(messages, tools, key):
                    emitted = True
                    yield chunk
                return
            except Exception as exc:
                last_error = exc
                if emitted or index + 1 == len(keys):
                    raise
                log.warning("%s key failed (%s); trying the next key", self.model.split("/", 1)[0], type(exc).__name__)
        if last_error is not None:
            raise last_error

    async def _stream_one(
        self,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]],
        api_key: str | None,
    ) -> AsyncIterator[Chunk]:
        # Use LiteLLM's bundled price table instead of fetching it from GitHub on import (slow, can hang).
        os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")
        import litellm  # slow import; only load it when a real model is used

        kwargs: dict[str, Any] = {"model": self.model, "messages": messages, "stream": True}
        if api_key:
            kwargs["api_key"] = api_key
        if tools:
            kwargs["tools"] = tools
        kwargs["stream_options"] = {"include_usage": True}

        # Tool calls arrive in pieces, keyed by index: the id and name first, the JSON args in parts.
        pending: dict[int, dict[str, str]] = {}
        response = await litellm.acompletion(**kwargs)
        usage = None
        async for chunk in response:
            if getattr(chunk, "usage", None) is not None:
                usage = from_openai(chunk.usage)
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

        if usage is not None:
            record(self.model, usage)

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


def _is_rate_limit(exc: Exception) -> bool:
    name = type(exc).__name__.lower()
    msg = str(exc).lower()
    return (
        "ratelimit" in name
        or "resourceexhausted" in name
        or "429" in msg
        or "rate limit" in msg
        or "quota" in msg
    )


def _cooldown_seconds(exc: Exception) -> float:
    response = getattr(exc, "response", None)
    headers = getattr(response, "headers", None) or {}
    header = headers.get("retry-after") or headers.get("Retry-After")
    if header is not None:
        try:
            return min(max(float(header), 5.0), MAX_COOLDOWN_S)
        except ValueError:
            pass
    match = _RETRY_AFTER_RE.search(str(exc))
    if match:
        units = {"ms": 0.001, "s": 1.0, "m": 60.0, "h": 3600.0}
        total = sum(float(v) * units[u] for v, u in _DURATION_PART_RE.findall(match.group(1)))
        if total > 0:
            return min(max(total, 5.0), MAX_COOLDOWN_S)
    return DEFAULT_RATE_LIMIT_COOLDOWN_S


class FallbackProvider:
    """Tries providers in order, cooling down rate-limited models and failing over immediately."""

    def __init__(
        self,
        entries: Sequence[tuple[str, Provider]],
        clock: Any = time.monotonic,
    ) -> None:
        if not entries:
            raise ValueError("FallbackProvider requires at least one provider")
        self._entries = list(entries)
        self._clock = clock
        self._cooldown_until: dict[str, float] = {}

    def _ordered_candidates(self) -> list[tuple[str, Provider]]:
        now = self._clock()
        ready = [(name, p) for name, p in self._entries if self._cooldown_until.get(name, 0.0) <= now]
        if ready:
            return ready
        # All models are cooling down: try the one whose cooldown ends soonest first.
        return sorted(self._entries, key=lambda item: self._cooldown_until.get(item[0], 0.0))

    async def stream(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> AsyncIterator[Chunk]:
        candidates = self._ordered_candidates()
        last_exc: Exception | None = None
        for idx, (name, provider) in enumerate(candidates):
            emitted_any = False
            try:
                async for chunk in provider.stream(messages, tools):
                    emitted_any = True
                    yield chunk
                _uvicorn_log.info("provider ok: model=%s", name)
                return
            except Exception as exc:
                last_exc = exc
                if emitted_any:
                    # Partial text already reached the player; let the loop send AssistantReset and retry.
                    raise
                if _is_rate_limit(exc):
                    cd = _cooldown_seconds(exc)
                    self._cooldown_until[name] = self._clock() + cd
                    msg = f"provider rate-limited: model={name} cooldown={cd:.0f}s"
                else:
                    self._cooldown_until[name] = self._clock() + 15.0
                    detail = str(exc).replace("\n", " ")[:180]
                    msg = f"provider failed: model={name} err={type(exc).__name__}: {detail}"
                if idx + 1 < len(candidates):
                    next_name = candidates[idx + 1][0]
                    log.warning("%s -> falling back to %s", msg, next_name)
                    _uvicorn_log.warning("%s -> falling back to %s", msg, next_name)
                    continue
                raise
        if last_exc is not None:
            raise last_exc


def _provider_for(model: str) -> Provider:
    try:
        import litellm  # noqa: F401
    except ImportError:
        from app.llm.http_provider import make_http_provider

        return make_http_provider(model)
    return LiteLLMProvider(model)


def make_provider(model: str, fallbacks: Sequence[str] = ()) -> Provider:
    """'fake' gives a model that needs no key (for running the game against the server)."""
    if model == "fake":
        from app.llm.fake import FakeGameProvider

        return FakeGameProvider()
    if not model:
        raise ValueError("ASSISTANT_MODEL is not set")
    chain: list[str] = [model]
    for fb in fallbacks:
        if fb and fb != "fake" and fb not in chain:
            chain.append(fb)
    if len(chain) == 1:
        return _provider_for(chain[0])
    return FallbackProvider([(name, _provider_for(name)) for name in chain])
