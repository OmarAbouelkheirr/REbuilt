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
    tool_timeout_s: float = 3.0
    host: str = "127.0.0.1"
    port: int = 8787

    def fallback_list(self) -> list[str]:
        return [m.strip() for m in self.fallback_models.split(",") if m.strip()]


@lru_cache
def get_settings() -> Settings:
    # Provider keys (GEMINI_API_KEY, OPENAI_API_KEY, ...) are read by LiteLLM from the process
    # environment, so load .env into it. Real environment variables win over the file.
    load_dotenv(ENV_FILE, override=False)
    return Settings()
