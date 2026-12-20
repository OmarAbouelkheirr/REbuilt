"""Cloudflare Python Worker entry for the HUB assistant.

Secrets arrive as Worker bindings. LiteLLM and the HTTP provider read provider
keys from the process environment, so copy them across before a request runs.
"""

import os

from workers import asgi

_SECRET_NAMES = (
    "GEMINI_API_KEY",
    "GEMINI_API_KEY_2",
    "GEMINI_API_KEY_3",
    "GEMINI_API_KEY_4",
    "GROQ_API_KEY",
    "GROQ_API_KEY_2",
    "GROQ_API_KEY_3",
    "GROQ_API_KEY_4",
    "GROQ_API_KEY_5",
    "GROQ_API_KEY_6",
    "VERTEXAI_API_KEY",
    "OPENAI_API_KEY",
    "ANTHROPIC_API_KEY",
)
_VAR_NAMES = (
    "ASSISTANT_MODEL",
    "ASSISTANT_FAST_MODEL",
    "ASSISTANT_FALLBACK_MODELS",
    "ASSISTANT_SUMMARIZER_MODEL",
    "ASSISTANT_GUARD_MODEL",
    "ASSISTANT_LIVE_LISTEN_MODELS",
    "ASSISTANT_LIVE_SPEAK_MODELS",
    "ASSISTANT_LIVE_VOICE",
    "ASSISTANT_ROUTER_ENABLED",
    "ASSISTANT_ROUTER_MODEL",
    "ASSISTANT_ROUTER_THRESHOLD",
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
            state = getattr(self.app, "state", None)
            db_binding = getattr(env, "DB", None)
            if state is not None and db_binding is not None:
                memory_store = getattr(state, "memory_store", None)
                if memory_store is not None and hasattr(memory_store, "set_d1"):
                    memory_store.set_d1(db_binding)
            ai_binding = getattr(env, "AI", None)
            if state is not None and ai_binding is not None:
                existing_router = getattr(state, "router", None)
                existing_embedder = getattr(existing_router, "embedder", None)
                if getattr(state, "ai_binding", None) is not ai_binding:
                    state.ai_binding = ai_binding
                    if existing_embedder is not None and hasattr(existing_embedder, "ai"):
                        existing_embedder.ai = ai_binding
                    else:
                        state.router = None
                        state.agent = None
            current = getattr(state, "settings", None) if state is not None else None
            if changed or not getattr(current, "model", ""):
                from app.config import get_settings

                get_settings.cache_clear()
                self.app.state.settings = get_settings()  # type: ignore[attr-defined]
                self.app.state.router = None  # type: ignore[attr-defined]
                self.app.state.agent = None  # type: ignore[attr-defined]
                self.app.state.summarizer = None  # type: ignore[attr-defined]
        await self.app(scope, receive, send)  # type: ignore[operator]


from app.main import app

Default = asgi.entrypoint(_EnvASGI(app))
