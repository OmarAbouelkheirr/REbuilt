"""Settings, read from the environment or ai-server/.env."""

from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, env_prefix="ASSISTANT_", extra="ignore")

    model: str = ""
    fast_model: str = ""
    fallback_models: str = ""
    summarizer_model: str = ""
    guard_model: str = ""
    router_enabled: bool = True
    router_model: str = "@cf/baai/bge-m3"
    router_threshold: float = 0.58
    memory_db_path: str = str(Path(__file__).resolve().parents[1] / "memory.sqlite3")
    max_tool_calls: int = 6
    # Visual actions as [[markers]] in the reply instead of tool calls (saves a model call each).
    ui_markers: bool = False
    tool_timeout_s: float = 3.0
    host: str = "127.0.0.1"
    port: int = 8787
    # Voice chat (Gemini Live). Comma-separated; the client moves to the next model when one
    # is out of quota. "listen" turns the player's speech into text, "speak" reads replies.
    live_listen_models: str = "gemini-3.5-transcribe-live,gemini-transcribe-live-1"
    live_speak_models: str = "gemini-3.1-flash-live-preview,gemini-4-live,gemini-3.8-live"
    live_voice: str = "Puck"

    def fallback_list(self) -> list[str]:
        return [m.strip() for m in self.fallback_models.split(",") if m.strip()]

    def live_models(self, purpose: str) -> list[str]:
        raw = self.live_listen_models if purpose == "listen" else self.live_speak_models
        return [m.strip() for m in raw.split(",") if m.strip()]


@lru_cache
def get_settings() -> Settings:
    # Provider keys (GEMINI_API_KEY, OPENAI_API_KEY, ...) are read by LiteLLM from the process
    # environment, so load .env into it. Real environment variables win over the file.
    load_dotenv(ENV_FILE, override=False)
    return Settings()
