"""Optional Arabic paragraph for the parent report.

The game sends structured counts only. This module never reads or stores chat text.
"""

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.agent.memory import LearnerMemory
from app.llm.provider import Provider, TextChunk

PROMPT_PATH = Path(__file__).resolve().parents[1] / "prompts" / "parent_report.md"
MAX_SUMMARY_CHARS = 6000
MAX_PARAGRAPH_CHARS = 800


@lru_cache
def parent_report_prompt() -> str:
    from app.bundled import prompt_text

    return prompt_text(PROMPT_PATH, "parent_report.md")


def parent_report_messages(summary: dict[str, Any], memory: LearnerMemory | None) -> list[dict[str, str]]:
    payload = {
        "summary": summary,
        "understood_concepts": list(memory.understood_concepts) if memory else [],
        "recurring_mistakes": list(memory.recurring_mistakes) if memory else [],
    }
    raw = json.dumps(payload, ensure_ascii=False)
    if len(raw) > MAX_SUMMARY_CHARS:
        raise ValueError("summary too large")
    return [
        {"role": "system", "content": parent_report_prompt()},
        {"role": "user", "content": raw},
    ]


async def write_parent_paragraph(provider: Provider, summary: dict[str, Any], memory: LearnerMemory | None) -> str:
    parts: list[str] = []
    async for chunk in provider.stream(parent_report_messages(summary, memory), []):
        if isinstance(chunk, TextChunk) and chunk.text:
            parts.append(chunk.text)
    return "".join(parts).strip()[:MAX_PARAGRAPH_CHARS]
