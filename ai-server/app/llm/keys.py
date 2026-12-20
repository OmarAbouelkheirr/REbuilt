"""Provider key rotation. Keys take turns, and a failed call tries the next one.

Groq reads GROQ_API_KEY through GROQ_API_KEY_6. Gemini reads GEMINI_API_KEY,
GEMINI_API_KEY_2, GEMINI_API_KEY_3 and GEMINI_API_KEY_4. Each key has its own free-tier quota.
"""

import os
import random
import threading

KEY_NAMES: dict[str, tuple[str, ...]] = {
    "GROQ": (
        "GROQ_API_KEY",
        "GROQ_API_KEY_2",
        "GROQ_API_KEY_3",
        "GROQ_API_KEY_4",
        "GROQ_API_KEY_5",
        "GROQ_API_KEY_6",
    ),
    "GEMINI": ("GEMINI_API_KEY", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3", "GEMINI_API_KEY_4"),
}

_lock = threading.Lock()
# Each server copy starts on a random key per provider, then rotates. Initialized
# lazily on the first request because Cloudflare Workers forbid randomness at startup.
_turns: dict[str, int] = {}


def provider_keys(provider: str) -> list[str]:
    found: list[str] = []
    for name in KEY_NAMES[provider]:
        value = os.environ.get(name, "").strip()
        if value and value not in found:
            found.append(value)
    return found


def key_order(provider: str) -> list[str]:
    """This call's key first, then the remaining keys in turn if that call fails."""
    keys = provider_keys(provider)
    if not keys:
        raise RuntimeError(f"{KEY_NAMES[provider][0]} is not set")
    with _lock:
        turn = _turns.get(provider)
        if turn is None:
            turn = random.randrange(len(keys))
        start = turn % len(keys)
        _turns[provider] = turn + 1
    return keys[start:] + keys[:start]


def groq_keys() -> list[str]:
    return provider_keys("GROQ")


def groq_key_order() -> list[str]:
    return key_order("GROQ")


def gemini_keys() -> list[str]:
    return provider_keys("GEMINI")


def gemini_key_order() -> list[str]:
    return key_order("GEMINI")
