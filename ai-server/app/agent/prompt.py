"""Builds the prompt. Static parts (persona, rules, format) form the system prompt, which stays
identical across turns so provider prompt caching works. Changing data goes into the user turn."""

import json
import re
from functools import lru_cache
from pathlib import Path

from app.bundled import prompt_text
from app.protocol import UserMessage

PROMPTS_DIR = Path(__file__).resolve().parents[1] / "prompts"
PROMPT_FILES = ("persona.md", "teaching_rules.md", "syntax.md", "format.md")


@lru_cache
def system_prompt() -> str:
    return "\n\n".join(prompt_text(PROMPTS_DIR / name, name) for name in PROMPT_FILES)


@lru_cache
def mode_prompt(mode: str) -> str:
    filename = f"mode_{mode}.md"
    return prompt_text(PROMPTS_DIR / filename, filename)


def render_user_message(
    message: UserMessage,
    rung: str | None = None,
    mode: str | None = None,
    player_code: str | None = None,
) -> str:
    """The full user turn. Per-turn instructions (mode, rung, language) live here, not in the system
    prompt, so the system prompt and older history stay a stable prefix for provider prompt caching."""
    parts: list[str] = []
    if mode:
        parts.append(f"<mode_instructions>\n{mode_prompt(mode)}\n</mode_instructions>")
    if message.context is not None:
        context = json.dumps(message.context.model_dump(), ensure_ascii=False)
        parts.append(f"<game_context>\n{context}\n</game_context>")
    if player_code:
        parts.append(f"<player_code>\n{player_code}\n</player_code>")
    if message.intent:
        parts.append(f"<button>{message.intent}</button>")
    if rung:
        parts.append(rung)
    lang = reply_language(message.text)
    parts.append(f"<reply_language>{lang}</reply_language>")
    parts.append(f"<player_message>\n{message.text}\n</player_message>")
    if lang != "English":
        parts.append(
            "<instruction>ردّ بالعامية المصرية البسيطة والطبيعية (مش فصحى تقيلة ومش لهجة خليجية أو شامية زي «إيش» أو «شو»)، "
            "وخلي أسماء الماكينات ومصطلحات الكود والأزرار بالإنجليزي.</instruction>"
        )
    return "\n".join(parts)


def compact_user_turn(content: str) -> str:
    """Shrink a past user turn once it has been answered: keep the player's words, the button and
    the objective (the summarizer reads it), drop the context snapshot and per-turn instructions.
    Idempotent, so it is safe to run over the whole history every turn."""
    player = _TAG_RE["player_message"].search(content)
    if player is None:
        return content  # not a turn rendered by render_user_message (e.g. a server note)
    parts: list[str] = []
    note = _compact_context(content)
    if note:
        parts.append(f"<game_context>{note}</game_context>")
    button = _TAG_RE["button"].search(content)
    if button:
        parts.append(button.group(0))
    parts.append(player.group(0))
    return "\n".join(parts)


def _compact_context(content: str) -> str:
    match = _TAG_RE["game_context"].search(content)
    if not match:
        return ""
    try:
        ctx = json.loads(match.group(1))
    except json.JSONDecodeError:
        return ""
    if not isinstance(ctx, dict):
        return ""
    kept = {k: ctx[k] for k in ("objective", "in_code_lesson") if ctx.get(k)}
    return json.dumps(kept, ensure_ascii=False) if kept else ""


_TAG_RE = {
    tag: re.compile(rf"<{tag}>\s*(.*?)\s*</{tag}>", re.DOTALL) for tag in ("player_message", "button", "game_context")
}


def reply_language(text: str) -> str:
    """Decided here, not by the model: small models drift to English when the prompt is English."""
    return "Egyptian Arabic (عامية مصرية)" if ARABIC_LETTER.search(text) else "English"


ARABIC_LETTER = re.compile(r"[؀-ۿ]")


CODE_RETRY_NOTE = (
    "[Server note] Your last draft had a code block longer than 2 lines during a code lesson. "
    "Write the reply again without it: point to the line or the idea, and let the player write the code."
)
