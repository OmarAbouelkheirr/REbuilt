"""Loads the shared tool contract (shared/assistant-tools.json) for the model."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

# ai-server/app/agent/tools.py -> repo root is parents[3]
_SHARED_CONTRACT = Path(__file__).resolve().parents[3] / "shared" / "assistant-tools.json"
# Copied next to the package for the Cloudflare Worker bundle, where shared/ is absent.
_BUNDLED_CONTRACT = Path(__file__).resolve().parents[1] / "assistant-tools.json"
CONTRACT_PATH = _SHARED_CONTRACT if _SHARED_CONTRACT.is_file() else _BUNDLED_CONTRACT


@lru_cache
def load_contract() -> dict[str, Any]:
    if CONTRACT_PATH.is_file():
        return json.loads(CONTRACT_PATH.read_text(encoding="utf-8"))
    from app.bundled import bundled_contract

    return bundled_contract()


def tool_definitions() -> list[dict[str, Any]]:
    """Tool list in the shape LiteLLM expects (OpenAI-style function tools)."""
    return [
        {
            "type": "function",
            "function": {
                "name": tool["name"],
                "description": tool["description"],
                "parameters": tool["input_schema"],
            },
        }
        for tool in load_contract()["tools"]
    ]


def tool_names() -> set[str]:
    return {tool["name"] for tool in load_contract()["tools"]}
