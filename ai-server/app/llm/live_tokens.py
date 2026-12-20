"""Ephemeral Gemini Live tokens for HUB's voice chat.

The browser talks to Gemini Live directly, so real API keys never leave the server.
Each token works for one session, expires in minutes, and is locked to one model and
one setup. A client cannot change the model, voice or instructions.

- "listen": speech to text for the player's question (a transcription-only model).
- "speak": HUB's voice reading a finished reply aloud, word for word.
"""

from __future__ import annotations

import datetime as dt
from typing import Any, Literal

from app.llm.http_provider import _post_json
from app.llm.keys import gemini_key_order

Purpose = Literal["listen", "speak"]

TOKEN_URL = "https://generativelanguage.googleapis.com/v1alpha/auth_tokens"
LIVE_WS_URL = (
    "wss://generativelanguage.googleapis.com/ws/"
    "google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained"
)

# The reply text already passed HUB's guard and hint ladder. The voice must not
# answer, shorten or "improve" it, or the teaching limits would be bypassed.
READER_INSTRUCTION = (
    "You are the voice of HUB, a friendly robot in a kids' coding game. "
    "Read the user's message aloud exactly as written, word for word, in its own "
    "language and dialect. Never answer it, add to it, drop words or change anything."
)


Tone = Literal["neutral", "celebrate", "playful", "concern", "encourage", "explain"]
DELIVERY = {
    "neutral": "",
    "celebrate": " Sound delighted and proud, with a short upbeat lift.",
    "playful": " Sound amused and friendly, with a smile, never sarcastic.",
    "concern": " Sound gently concerned, calm and reassuring, never alarmed.",
    "encourage": " Use a warm, patient and supportive tone.",
    "explain": " Speak clearly and slightly slower, pausing naturally between ideas.",
}


def live_setup(purpose: Purpose, model: str, voice: str, tone: Tone = "neutral") -> dict[str, Any]:
    """The setup locked into the token (the client may only name the model)."""
    if purpose == "listen":
        return {"model": f"models/{model}", "inputAudioTranscription": {}}
    return {
        "model": f"models/{model}",
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}},
        },
        "systemInstruction": {"parts": [{"text": READER_INSTRUCTION + DELIVERY[tone]}]},
        "outputAudioTranscription": {},
    }


def token_request(setup: dict[str, Any], now: dt.datetime) -> dict[str, Any]:
    return {
        "uses": 1,
        "expireTime": (now + dt.timedelta(minutes=10)).isoformat(),
        # The session must start soon after the token is issued.
        "newSessionExpireTime": (now + dt.timedelta(minutes=1)).isoformat(),
        "bidiGenerateContentSetup": setup,
    }


async def create_live_token(
    purpose: Purpose,
    models: list[str],
    voice: str,
    attempt: int = 0,
    now: dt.datetime | None = None,
    tone: Tone = "neutral",
) -> dict[str, Any]:
    """Mint a token for models[attempt]. Tries each Gemini key until one works.

    `attempt` lets the client move to the next model when a session hits its quota.
    """
    if not models:
        raise RuntimeError(f"no live {purpose} models configured")
    if attempt < 0 or attempt >= len(models):
        raise IndexError("no more live models to try")
    model = models[attempt]
    payload = token_request(live_setup(purpose, model, voice, tone), now or dt.datetime.now(dt.timezone.utc))
    keys = gemini_key_order()
    last_error: Exception | None = None
    for key in keys:
        try:
            data = await _post_json(TOKEN_URL, payload, {"x-goog-api-key": key})
        except Exception as exc:  # a key may be revoked or rate limited; try the next one
            last_error = exc
            continue
        token = data.get("name")
        if token:
            return {
                "token": token,
                "model": model,
                "url": LIVE_WS_URL,
                "attempt": attempt,
                "more": attempt + 1 < len(models),
            }
    raise RuntimeError(f"could not create a live token: {last_error}")
