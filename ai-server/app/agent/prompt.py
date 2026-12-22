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
    session_locale: str = "en",
) -> str:
    """The full user turn. Per-turn instructions (mode, rung, language) live here, not in the system
    prompt, so the system prompt and older history stay a stable prefix for provider prompt caching."""
    parts: list[str] = []
    if mode:
        parts.append(f"<mode_instructions>\n{mode_prompt(mode)}\n</mode_instructions>")
    if message.context is not None:
        snapshot = message.context.model_dump()
        if message.context.progress is not None:
            done, total = message.context.progress
            snapshot["remaining"] = max(0, total - done)
        context = json.dumps(snapshot, ensure_ascii=False)
        parts.append(f"<game_context>\n{context}\n</game_context>")
        ctx = message.context
        if ctx.available and ctx.available.chapter == 1 and not ctx.in_code_lesson:
            parts.append(
                "<instruction>Chapter 1 is the manual introduction. The player acts on foot. "
                "Never suggest Cart-1, programming or Run here. For deliveries, if the hero carries "
                "Materials, direct them to the objective building now. Otherwise gather scrap first. "
                "For deliveries, remaining is the exact number of units still to deliver. "
                "Carried units have not been delivered yet. Never subtract them from remaining. "
                "If the player already holds enough, say so. Only give the next relevant step.</instruction>"
            )
    if player_code:
        parts.append(f"<player_code>\n{player_code}\n</player_code>")
    if message.intent:
        parts.append(f"<button>{message.intent}</button>")
    if rung:
        parts.append(rung)
    lang = reply_language(message.text, session_locale)
    parts.append(f"<reply_language>{lang}</reply_language>")
    parts.append(f"<player_message>\n{message.text}\n</player_message>")
    ctx = message.context
    if ctx and ctx.objective_id in {"gather-hub", "gather-gen"} and ctx.progress and ctx.player:
        cargo = ctx.player.carrying
        remaining = max(0, ctx.progress[1] - ctx.progress[0])
        if remaining and cargo and cargo.kind == "materials" and cargo.amount >= remaining:
            destination = "Central Hub" if ctx.objective_id == "gather-hub" else "Generator"
            parts.append(
                f"<instruction>The hero already holds ALL {remaining} remaining Materials. "
                f"Delivering them to the {destination} finishes this objective. "
                "No more gathering is needed. Do not suggest another trip.</instruction>"
            )
    if lang != "English":
        parts.append(
            "<instruction>ردّ بالعامية المصرية البسيطة والطبيعية (مش فصحى تقيلة ومش لهجة خليجية أو شامية زي «إيش» أو «شو»). "
            "اللاعب فاتح اللعبة بالعربي، فاستخدم أسماء الأزرار والمباني والشاشة بالعربي بالظبط زي ما بتظهر في اللعبة، "
            "وما تقولش أبداً كلمات إنجليزي للواجهة زي HUD أو Goal أو Build أو Run أو Stop أو Inspector. "
            "استخدم الأسماء العربية دي: الهدف (بدل Goal)، الشريط اللي تحت أو الشاشة (بدل HUD)، المتجر (بدل Build/Shop)، "
            "المكتبة (بدل Library)، التقرير (بدل Report)، السجلات (بدل Logs)، الماكينات (بدل Machines)، "
            "شغّل (بدل Run)، وقّفها (بدل Stop)، صلّح (بدل Repair)، جمّع / وصّل (بدل Gather/Deliver)، "
            "ورّيني على الخريطة (بدل Show on Map)، المركز الرئيسي (بدل Hub)، المولّد (بدل Generator)، "
            "كومة الخردة (بدل scrap pile)، المخزن (بدل Warehouse)، الكروت / البلوكات / الكود (بدل Cards/Blocks/Code). "
            "سيب بس أوامر الكود البرمجي نفسها (زي repeat و if و set) و Cart-1 زي ما هي لما تشرح كود.</instruction>"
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


def reply_language(text: str, session_locale: str = "en") -> str:
    """Decided here, not by the model: small models drift to English when the prompt is English."""
    if ARABIC_LETTER.search(text) or session_locale == "ar":
        return "Egyptian Arabic (عامية مصرية)"
    return "English"


ARABIC_LETTER = re.compile(r"[؀-ۿ]")


CODE_RETRY_NOTE = (
    "[Server note] Your last draft had a code block longer than 2 lines during a code lesson. "
    "Write the reply again without it: point to the line or the idea, and let the player write the code."
)
