"""Fallback text bundled into the Cloudflare Worker, where .md and .json files are not uploaded."""

from pathlib import Path
from typing import Any


def prompt_text(path: Path, name: str) -> str:
    if path.is_file():
        return path.read_text(encoding="utf-8").strip()
    from app.bundled_text import PROMPTS

    return str(PROMPTS[name]).strip()


def bundled_contract() -> dict[str, Any]:
    from app.bundled_text import CONTRACT

    return CONTRACT
