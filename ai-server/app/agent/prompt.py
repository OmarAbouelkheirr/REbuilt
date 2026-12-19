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


def render_user_message(message: UserMessage) -> str:
    parts: list[str] = []
    if message.context is not None:
        context = json.dumps(message.context.model_dump(), ensure_ascii=False)
        parts.append(f"<game_context>\n{context}\n</game_context>")
    if message.intent:
        parts.append(f"<button>{message.intent}</button>")
    lang = reply_language(message.text)
    parts.append(f"<reply_language>{lang}</reply_language>")
    parts.append(f"<player_message>\n{message.text}\n</player_message>")
    if lang != "English":
        parts.append(
            "<instruction>ردّ بالعامية المصرية البسيطة والطبيعية (مش فصحى تقيلة ومش لهجة خليجية أو شامية زي «إيش» أو «شو»)، "
            "وخلي أسماء الماكينات ومصطلحات الكود والأزرار بالإنجليزي.</instruction>"
        )
    return "\n".join(parts)


def reply_language(text: str) -> str:
    """Decided here, not by the model: small models drift to English when the prompt is English."""
    return "Egyptian Arabic (عامية مصرية)" if ARABIC_LETTER.search(text) else "English"


ARABIC_LETTER = re.compile(r"[؀-ۿ]")


CODE_RETRY_NOTE = (
    "[Server note] Your last draft had a code block longer than 2 lines during a code lesson. "
    "Write the reply again without it: point to the line or the idea, and let the player write the code."
)
