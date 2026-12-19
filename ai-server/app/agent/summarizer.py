"""Background learner memory summarizer (AI-4).

Runs after a conversation finishes using a small LLM call so the player never waits.
Updates only the structured summary in MemoryStore (no raw conversation transcripts saved).
"""

import json
import logging
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.agent.memory import LearnerMemory, MemoryStore
from app.llm.provider import Provider, TextChunk

log = logging.getLogger(__name__)

SUMMARIZER_PROMPT_FILE = Path(__file__).resolve().parents[1] / "prompts" / "summarizer.md"

_PLAYER_MSG_RE = re.compile(r"<player_message>\s*(.*?)\s*</player_message>", re.DOTALL)
_GAME_CTX_RE = re.compile(r"<game_context>\s*(.*?)\s*</game_context>", re.DOTALL)
_JSON_FENCE_RE = re.compile(r"```(?:json)?\s*(\{.*?\})\s*```", re.DOTALL)

MAX_TRANSCRIPT_CHARS = 4000
MAX_TURN_CHARS = 400


@lru_cache
def summarizer_prompt() -> str:
    from app.bundled import prompt_text

    return prompt_text(SUMMARIZER_PROMPT_FILE, "summarizer.md")


def format_transcript(history: list[dict[str, Any]]) -> str:
    """Extract a compact user/assistant transcript from session history for summarization."""
    lines: list[str] = []
    has_user = False
    has_assistant = False

    for msg in history:
        role = msg.get("role")
        content = msg.get("content")
        if not isinstance(content, str) or not content.strip():
            continue

        if role == "user":
            objective_note = _extract_objective_note(content)
            player_match = _PLAYER_MSG_RE.search(content)
            text = player_match.group(1).strip() if player_match else content.strip()
            if not text:
                continue
            has_user = True
            prefix = f"[Context: {objective_note}] " if objective_note else ""
            lines.append(f"Player: {prefix}{text[:MAX_TURN_CHARS]}")
        elif role == "assistant":
            text = content.strip()
            if text in ("[reply cancelled by the player]", "[reply failed]", "[no answer]"):
                continue
            has_assistant = True
            lines.append(f"HUB: {text[:MAX_TURN_CHARS]}")

    if not (has_user and has_assistant):
        return ""

    transcript = "\n".join(lines)
    if len(transcript) > MAX_TRANSCRIPT_CHARS:
        transcript = transcript[-MAX_TRANSCRIPT_CHARS:]
    return transcript


def _extract_objective_note(user_content: str) -> str:
    match = _GAME_CTX_RE.search(user_content)
    if not match:
        return ""
    try:
        ctx = json.loads(match.group(1))
    except json.JSONDecodeError:
        return ""
    parts: list[str] = []
    if isinstance(ctx, dict):
        objective = ctx.get("objective")
        if isinstance(objective, str) and objective.strip():
            parts.append(f"objective={objective.strip()[:120]}")
        if ctx.get("in_code_lesson"):
            parts.append("in_code_lesson=true")
        diags = ctx.get("diagnostics")
        if isinstance(diags, list) and diags:
            parts.append(f"diagnostics={len(diags)}")
    return ", ".join(parts)


def parse_summary_json(raw: str, player_id: str) -> LearnerMemory | None:
    """Parse the summarizer LLM output into a normalized LearnerMemory."""
    text = raw.strip()
    if not text:
        return None

    fence = _JSON_FENCE_RE.search(text)
    if fence:
        text = fence.group(1)
    else:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end > start:
            text = text[start : end + 1]

    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        log.warning("summarizer returned invalid JSON")
        return None

    if not isinstance(data, dict):
        return None

    memory = LearnerMemory(
        player_id=player_id,
        understood_concepts=data.get("understood_concepts") if isinstance(data.get("understood_concepts"), list) else [],
        recurring_mistakes=data.get("recurring_mistakes") if isinstance(data.get("recurring_mistakes"), list) else [],
        chapters=data.get("chapters") if isinstance(data.get("chapters"), list) else [],
        notes=data.get("notes") if isinstance(data.get("notes"), str) else "",
    )
    return memory.normalized()


class Summarizer:
    """Summarizes completed conversations into persistent LearnerMemory in the background."""

    def __init__(self, provider: Provider, store: MemoryStore) -> None:
        self.provider = provider
        self.store = store
        self.system = summarizer_prompt()

    async def summarize(self, player_id: str, history: list[dict[str, Any]]) -> LearnerMemory | None:
        transcript = format_transcript(history)
        if not transcript:
            return None

        existing = await self.store.aget(player_id)
        existing_json = json.dumps(
            existing.to_summary_dict()
            if existing is not None
            else {"understood_concepts": [], "recurring_mistakes": [], "chapters": [], "notes": ""},
            ensure_ascii=False,
        )

        user_prompt = (
            f"<existing_memory>\n{existing_json}\n</existing_memory>\n\n"
            f"<conversation_transcript>\n{transcript}\n</conversation_transcript>"
        )
        messages = [
            {"role": "system", "content": self.system},
            {"role": "user", "content": user_prompt},
        ]

        chunks: list[str] = []
        stream = self.provider.stream(messages, tools=[])
        try:
            async for chunk in stream:
                if isinstance(chunk, TextChunk):
                    chunks.append(chunk.text)
        except Exception as exc:
            log.warning("background summarization failed: %s", type(exc).__name__)
            return None
        finally:
            aclose = getattr(stream, "aclose", None)
            if aclose is not None:
                await aclose()

        parsed = parse_summary_json("".join(chunks), player_id)
        if parsed is None:
            return None
        return await self.store.aupsert(parsed)
