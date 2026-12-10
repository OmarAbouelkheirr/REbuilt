"""Loads the shared tool contract (shared/assistant-tools.json) for the model."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

# ai-server/app/agent/tools.py -> repo root is parents[3]
CONTRACT_PATH = Path(__file__).resolve().parents[3] / "shared" / "assistant-tools.json"


@lru_cache
def load_contract() -> dict[str, Any]:
    return json.loads(CONTRACT_PATH.read_text(encoding="utf-8"))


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
