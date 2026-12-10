"""Cloudflare Python Worker entry for the HUB assistant.

Secrets arrive as Worker bindings. LiteLLM and the HTTP provider read provider
keys from the process environment, so copy them across before a request runs.
"""

import os

from workers import asgi

_SECRET_NAMES = (
    "GEMINI_API_KEY",
    "GROQ_API_KEY",
    "GROQ_API_KEY_2",
    "VERTEXAI_API_KEY",
    "OPENAI_API_KEY",
    "ANTHROPIC_API_KEY",
)
_VAR_NAMES = (
    "ASSISTANT_MODEL",
    "ASSISTANT_FALLBACK_MODELS",
    "ASSISTANT_SUMMARIZER_MODEL",
    "ASSISTANT_GUARD_MODEL",
    "ASSISTANT_MAX_TOOL_CALLS",
    "ASSISTANT_TOOL_TIMEOUT_S",
    "ASSISTANT_MEMORY_DB_PATH",
)


def _read_binding(env: object, name: str) -> str | None:
    try:
        value = getattr(env, name, None)
    except Exception:
        return None
    if value is None or value == "":
        return None
    return str(value)


def _bind_env(env: object) -> bool:
    changed = False
    for name in (*_SECRET_NAMES, *_VAR_NAMES):
        value = _read_binding(env, name)
        if value is None:
            continue
        if os.environ.get(name) != value:
            os.environ[name] = value
            changed = True
    return changed


class _EnvASGI:
    def __init__(self, app: object) -> None:
        self.app = app

    async def __call__(self, scope: dict, receive: object, send: object) -> None:
        env = scope.get("env")
        if env is not None:
            changed = _bind_env(env)
            settings = getattr(self.app, "state", None)
            current = getattr(settings, "settings", None) if settings is not None else None
            if changed or not getattr(current, "model", ""):
                from app.config import get_settings

                get_settings.cache_clear()
                self.app.state.settings = get_settings()  # type: ignore[attr-defined]
                self.app.state.agent = None  # type: ignore[attr-defined]
                self.app.state.summarizer = None  # type: ignore[attr-defined]
        await self.app(scope, receive, send)  # type: ignore[operator]


from app.main import app

Default = asgi.entrypoint(_EnvASGI(app))
