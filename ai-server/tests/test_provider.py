"""Unit tests for FallbackProvider rate-limit failover and cooldown."""

from collections.abc import AsyncIterator
from typing import Any

import pytest

from app.llm import keys
from app.llm.http_provider import GroqProvider, ProviderHttpError
from app.llm.provider import Chunk, FallbackProvider, TextChunk


class RateLimitError(Exception):
    pass


class StubProvider:
    def __init__(self, reply: str | None = None, error: Exception | None = None) -> None:
        self.reply = reply
        self.error = error
        self.calls = 0

    async def stream(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> AsyncIterator[Chunk]:
        self.calls += 1
        if self.error is not None:
            raise self.error
        if self.reply:
            yield TextChunk(self.reply)


@pytest.mark.asyncio
async def test_fallback_switches_on_rate_limit_and_respects_cooldown():
    now = [100.0]
    p1 = StubProvider(error=RateLimitError("429 try again in 30s"))
    p2 = StubProvider(reply="from fallback")
    fb = FallbackProvider([("primary", p1), ("backup", p2)], clock=lambda: now[0])

    # First call hits p1 -> rate limited -> immediately falls back to p2
    chunks = [c async for c in fb.stream([], [])]
    assert chunks == [TextChunk("from fallback")]
    assert p1.calls == 1
    assert p2.calls == 1

    # Second call within cooldown skips p1 completely and goes straight to p2
    now[0] += 10.0
    chunks2 = [c async for c in fb.stream([], [])]
    assert chunks2 == [TextChunk("from fallback")]
    assert p1.calls == 1
    assert p2.calls == 2

    # Once cooldown expires (30s+), p1 is tried again and succeeds
    p1.error = None
    p1.reply = "primary recovered"
    now[0] += 25.0
    chunks3 = [c async for c in fb.stream([], [])]
    assert chunks3 == [TextChunk("primary recovered")]
    assert p1.calls == 2


def test_groq_keys_alternate_each_call(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("GROQ_API_KEY", "key-a")
    monkeypatch.setenv("GROQ_API_KEY_2", "key-b")
    keys._turn = 0
    assert keys.groq_key_order() == ["key-a", "key-b"]
    assert keys.groq_key_order() == ["key-b", "key-a"]
    assert keys.groq_key_order() == ["key-a", "key-b"]


@pytest.mark.asyncio
async def test_groq_uses_the_other_key_when_the_first_fails(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("GROQ_API_KEY", "key-a")
    monkeypatch.setenv("GROQ_API_KEY_2", "key-b")
    keys._turn = 0
    seen: list[str] = []

    async def fake_post(url: str, payload: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
        del url, payload
        auth = headers["Authorization"]
        seen.append(auth)
        if auth.endswith("key-a"):
            raise ProviderHttpError(429, "rate limit")
        return {"choices": [{"message": {"content": "ok"}}]}

    monkeypatch.setattr("app.llm.http_provider._post_json", fake_post)
    chunks = [chunk async for chunk in GroqProvider("groq/test-model").stream([], [])]
    assert seen == ["Bearer key-a", "Bearer key-b"]
    assert chunks == [TextChunk("ok")]
