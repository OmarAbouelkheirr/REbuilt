"""Groq key rotation. Two keys take turns, and a failed call tries the other one."""

import os
import random
import threading

_lock = threading.Lock()
# Each server copy starts on a random key, then alternates. A fresh Cloudflare
# isolate would otherwise send its first calls to the same key.
_turn = random.randrange(2)


def groq_keys() -> list[str]:
    found: list[str] = []
    for name in ("GROQ_API_KEY", "GROQ_API_KEY_2"):
        value = os.environ.get(name, "").strip()
        if value and value not in found:
            found.append(value)
    return found


def groq_key_order() -> list[str]:
    """This call's key first, then the other key if that call fails."""
    keys = groq_keys()
    if not keys:
        raise RuntimeError("GROQ_API_KEY is not set")
    global _turn
    with _lock:
        start = _turn % len(keys)
        _turn += 1
    return keys[start:] + keys[:start]
