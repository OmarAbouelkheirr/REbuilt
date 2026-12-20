"""LLM Reply Guard (AI-5): reviews a draft reply before finalizing it.

Catches what the deterministic 2-line code filter cannot:
- Verbal or inline-code solution leakage during an active code lesson.
- Tone/vocabulary mismatch for the player's age band (e.g., under_10).
- Hallucinated UI controls, non-canonical commands, or future spoilers.

Fails open on provider or JSON errors so the guard never breaks gameplay.
"""

from dataclasses import dataclass
from functools import lru_cache
import json
import logging
from pathlib import Path
from typing import Any

from app.llm.provider import Provider, TextChunk
from app.protocol import LearnerProfile, TurnContext

log = logging.getLogger(__name__)
_PROMPT_PATH = Path(__file__).resolve().parents[1] / "prompts" / "guard.md"


@lru_cache
def guard_system_prompt() -> str:
    from app.bundled import prompt_text

    return prompt_text(_PROMPT_PATH, "guard.md")


def needs_review(context: TurnContext | None, profile: LearnerProfile | None, help_rung: int | None) -> bool:
    """The guard's strict rules (solution leaks, help rungs, under-10 fit) only bite in these turns.
    Elsewhere a review costs a model call and mostly produced false rejections, so it is skipped."""
    if context is not None and context.in_code_lesson:
        return True
    if help_rung is not None:
        return True
    return profile is not None and profile.age_band == "under_10"


@dataclass(frozen=True)
class GuardVerdict:
    ok: bool
    reason: str = ""


class ReplyGuard:
    """Small, fast LLM reviewer run by the LangGraph `guard` node."""

    def __init__(self, provider: Provider) -> None:
        self.provider = provider

    async def review(
        self,
        *,
        draft: str,
        player_message: str,
        context: TurnContext | None,
        profile: LearnerProfile | None,
        help_rung: int | None = None,
    ) -> GuardVerdict:
        if not draft.strip():
            return GuardVerdict(ok=True)

        payload: dict[str, Any] = {
            "in_code_lesson": bool(context and context.in_code_lesson),
            "objective": context.objective if context else None,
            "player": context.player.model_dump() if context and context.player else None,
            "progress": context.progress if context else None,
            # Controls the game itself teaches: replies that follow them are not hallucinations.
            "unlocked_hints": list(context.hints) if context else [],
            "open_editor": context.open_editor if context else None,
            "available": context.available.model_dump() if context and context.available else None,
            "profile": profile.model_dump() if profile else None,
            "help_rung": help_rung,
            "player_message": player_message,
            "draft_reply": draft,
        }
        messages = [
            {"role": "system", "content": guard_system_prompt()},
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
        ]

        chunks: list[str] = []
        try:
            async for chunk in self.provider.stream(messages, []):
                if isinstance(chunk, TextChunk):
                    chunks.append(chunk.text)
        except Exception as exc:
            log.warning("guard review failed (%s); failing open", type(exc).__name__)
            return GuardVerdict(ok=True)

        return parse_guard_verdict("".join(chunks))


def parse_guard_verdict(raw: str) -> GuardVerdict:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if len(lines) >= 2:
            text = "\n".join(lines[1:-1] if lines[-1].strip() == "```" else lines[1:]).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        return GuardVerdict(ok=True)
    try:
        data = json.loads(text[start : end + 1])
    except json.JSONDecodeError:
        return GuardVerdict(ok=True)
    if not isinstance(data, dict):
        return GuardVerdict(ok=True)
    ok = data.get("ok")
    if ok is False:
        reason = str(data.get("reason") or "Reply violated teaching or age-fit rules.").strip()
        return GuardVerdict(ok=False, reason=reason)
    return GuardVerdict(ok=True)
