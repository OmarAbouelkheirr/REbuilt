"""Ephemeral Gemini Live tokens for HUB voice chat."""

import datetime as dt
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.llm import keys, live_tokens
from app.llm.http_provider import ProviderHttpError
from app.llm.live_tokens import READER_INSTRUCTION, create_live_token, live_setup, token_request
from app.main import create_app


def _keys(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "gem-a")
    monkeypatch.setenv("GEMINI_API_KEY_2", "gem-b")
    monkeypatch.delenv("GEMINI_API_KEY_3", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY_4", raising=False)
    keys._turns.clear()
    keys._turns["GEMINI"] = 0


def test_listen_setup_only_transcribes():
    setup = live_setup("listen", "transcribe-model", "Puck")
    assert setup == {"model": "models/transcribe-model", "inputAudioTranscription": {}}


def test_speak_setup_locks_voice_and_word_for_word_reading():
    setup = live_setup("speak", "live-model", "Puck")
    assert setup["model"] == "models/live-model"
    assert setup["generationConfig"]["responseModalities"] == ["AUDIO"]
    assert setup["generationConfig"]["speechConfig"]["voiceConfig"]["prebuiltVoiceConfig"]["voiceName"] == "Puck"
    assert setup["systemInstruction"]["parts"][0]["text"] == READER_INSTRUCTION
    assert "word for word" in READER_INSTRUCTION


def test_token_is_single_use_and_short_lived():
    now = dt.datetime(2026, 12, 20, 12, 0, tzinfo=dt.timezone.utc)
    body = token_request({"model": "models/x"}, now)
    assert body["uses"] == 1
    assert dt.datetime.fromisoformat(body["expireTime"]) - now <= dt.timedelta(minutes=10)
    assert dt.datetime.fromisoformat(body["newSessionExpireTime"]) - now <= dt.timedelta(minutes=1)
    assert body["bidiGenerateContentSetup"] == {"model": "models/x"}


@pytest.mark.asyncio
async def test_token_tries_the_next_key_and_picks_the_model_for_the_attempt(monkeypatch: pytest.MonkeyPatch):
    _keys(monkeypatch)
    seen: list[tuple[str, str]] = []

    async def fake_post(url: str, payload: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
        seen.append((headers["x-goog-api-key"], payload["bidiGenerateContentSetup"]["model"]))
        if headers["x-goog-api-key"] == "gem-a":
            raise ProviderHttpError(429, "quota")
        return {"name": "auth_tokens/abc"}

    monkeypatch.setattr(live_tokens, "_post_json", fake_post)
    result = await create_live_token("speak", ["m0", "m1"], "Puck", attempt=1)
    assert seen == [("gem-a", "models/m1"), ("gem-b", "models/m1")]
    assert result["token"] == "auth_tokens/abc"
    assert result["model"] == "m1"
    assert result["more"] is False
    assert result["url"].endswith("BidiGenerateContentConstrained")


@pytest.mark.asyncio
async def test_token_fails_when_every_key_fails(monkeypatch: pytest.MonkeyPatch):
    _keys(monkeypatch)

    async def fake_post(url: str, payload: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
        raise ProviderHttpError(403, "denied")

    monkeypatch.setattr(live_tokens, "_post_json", fake_post)
    with pytest.raises(RuntimeError):
        await create_live_token("listen", ["m0"], "Puck")


def test_endpoint_returns_a_token_and_never_a_real_key(monkeypatch: pytest.MonkeyPatch):
    _keys(monkeypatch)

    async def fake_post(url: str, payload: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
        return {"name": "auth_tokens/xyz"}

    monkeypatch.setattr(live_tokens, "_post_json", fake_post)
    settings = Settings(model="fake", live_listen_models="listen-a", live_speak_models="speak-a,speak-b")
    client = TestClient(create_app(settings=settings))
    res = client.post("/api/live-token", json={"purpose": "speak"})
    assert res.status_code == 200
    body = res.json()
    assert body["token"] == "auth_tokens/xyz" and body["model"] == "speak-a" and body["more"] is True
    assert "gem-a" not in res.text and "gem-b" not in res.text
    assert client.post("/api/live-token", json={"purpose": "speak", "attempt": 2}).status_code == 404
    assert client.post("/api/live-token", json={"purpose": "chat"}).status_code == 422
    assert client.post("/api/live-token", json={"purpose": "speak", "tone": "celebrate"}).status_code == 200
    assert client.post("/api/live-token", json={"purpose": "speak", "tone": "custom"}).status_code == 422


@pytest.mark.parametrize("tone", ["celebrate", "playful", "encourage", "concern", "explain"])
def test_delivery_preserves_reader_rules_and_does_not_change_listening(tone):
    text = live_setup("speak", "model", "Puck", tone)["systemInstruction"]["parts"][0]["text"]
    assert text.startswith(READER_INSTRUCTION) and len(text) > len(READER_INSTRUCTION)
    assert live_setup("listen", "model", "Puck", tone) == live_setup("listen", "model", "Puck")


def test_endpoint_reports_unavailable_voice(monkeypatch: pytest.MonkeyPatch):
    _keys(monkeypatch)

    async def fake_post(url: str, payload: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
        raise ProviderHttpError(500, "down")

    monkeypatch.setattr(live_tokens, "_post_json", fake_post)
    client = TestClient(create_app(settings=Settings(model="fake")))
    assert client.post("/api/live-token", json={"purpose": "listen"}).status_code == 503
