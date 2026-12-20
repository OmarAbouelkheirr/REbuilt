"""Unit tests for FallbackProvider rate-limit failover and cooldown."""

from collections.abc import AsyncIterator
from typing import Any

import pytest

from app.llm import keys
from app.llm.http_provider import GeminiProvider, GroqProvider, ProviderHttpError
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
    for n in range(3, 7):
        monkeypatch.delenv(f"GROQ_API_KEY_{n}", raising=False)
    keys._turns.clear()
    keys._turns["GROQ"] = 0
    assert keys.groq_key_order() == ["key-a", "key-b"]
    assert keys.groq_key_order() == ["key-b", "key-a"]
    assert keys.groq_key_order() == ["key-a", "key-b"]


@pytest.mark.asyncio
async def test_groq_uses_the_other_key_when_the_first_fails(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("GROQ_API_KEY", "key-a")
    monkeypatch.setenv("GROQ_API_KEY_2", "key-b")
    for n in range(3, 7):
        monkeypatch.delenv(f"GROQ_API_KEY_{n}", raising=False)
    keys._turns.clear()
    keys._turns["GROQ"] = 0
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


def _set_gemini_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "gem-a")
    monkeypatch.setenv("GEMINI_API_KEY_2", "gem-b")
    monkeypatch.setenv("GEMINI_API_KEY_3", "gem-c")
    monkeypatch.delenv("GEMINI_API_KEY_4", raising=False)
    keys._turns.clear()
    keys._turns["GEMINI"] = 0


def test_gemini_keys_rotate_through_all_three(monkeypatch: pytest.MonkeyPatch):
    _set_gemini_keys(monkeypatch)
    assert keys.gemini_key_order() == ["gem-a", "gem-b", "gem-c"]
    assert keys.gemini_key_order() == ["gem-b", "gem-c", "gem-a"]
    assert keys.gemini_key_order() == ["gem-c", "gem-a", "gem-b"]
    assert keys.gemini_key_order() == ["gem-a", "gem-b", "gem-c"]


def test_gemini_skips_missing_and_duplicate_keys(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("GEMINI_API_KEY", "gem-a")
    monkeypatch.setenv("GEMINI_API_KEY_2", "gem-a")
    monkeypatch.delenv("GEMINI_API_KEY_3", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY_4", raising=False)
    assert keys.gemini_keys() == ["gem-a"]


def test_gemini_and_groq_rotate_independently(monkeypatch: pytest.MonkeyPatch):
    _set_gemini_keys(monkeypatch)
    monkeypatch.setenv("GROQ_API_KEY", "key-a")
    monkeypatch.setenv("GROQ_API_KEY_2", "key-b")
    for n in range(3, 7):
        monkeypatch.delenv(f"GROQ_API_KEY_{n}", raising=False)
    keys._turns["GROQ"] = 0
    assert keys.gemini_key_order()[0] == "gem-a"
    assert keys.groq_key_order()[0] == "key-a"
    assert keys.gemini_key_order()[0] == "gem-b"


@pytest.mark.asyncio
async def test_gemini_uses_the_next_key_when_one_is_rate_limited(monkeypatch: pytest.MonkeyPatch):
    _set_gemini_keys(monkeypatch)
    seen: list[str] = []

    async def fake_post(url: str, payload: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
        del payload
        assert "key=" not in url
        seen.append(headers["x-goog-api-key"])
        if len(seen) < 3:
            raise ProviderHttpError(429, "quota")
        return {"candidates": [{"content": {"parts": [{"text": "ok"}]}}]}

    monkeypatch.setattr("app.llm.http_provider._post_json", fake_post)
    chunks = [chunk async for chunk in GeminiProvider("gemini/test-model").stream([], [])]
    assert seen == ["gem-a", "gem-b", "gem-c"]
    assert chunks == [TextChunk("ok")]


@pytest.mark.asyncio
async def test_gemini_raises_after_every_key_fails(monkeypatch: pytest.MonkeyPatch):
    _set_gemini_keys(monkeypatch)

    async def fake_post(url: str, payload: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
        raise ProviderHttpError(429, "quota")

    monkeypatch.setattr("app.llm.http_provider._post_json", fake_post)
    with pytest.raises(ProviderHttpError):
        [chunk async for chunk in GeminiProvider("gemini/test-model").stream([], [])]
