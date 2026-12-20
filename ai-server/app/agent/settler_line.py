"""Short text-only settler line generator for work order announcements.

Validates that the LLM output:
- is non-empty and short (<= 2 sentences, no code blocks)
- mentions at least one building term and one sensor term from the template
Otherwise returns valid=False with a rejection reason so the game uses its offline fallback immediately.
"""

import re
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.llm.provider import Provider, TextChunk

PERSONA_BRIEFS: dict[str, str] = {
    "teo": "Teo: dramatic, warm electrician. In Egyptian Arabic uses 'يا هندسة'. In English energetic shop-floor tone.",
    "ruth": "Ruth: warm, caring farm & camp caretaker. In Egyptian Arabic says 'يا بطل'. In English kind and encouraging.",
    "mara": "Mara: blunt, funny builder & logistics lead. Dry humor, gets straight to the point.",
    "nadia": "Nadia: terse radio scout. Very crisp, radio style ('حوّل' in Arabic, 'Over.' in English).",
}

_SENTENCE_SPLIT_RE = re.compile(r"[.!?؟\n]+")
_CODE_FENCE_RE = re.compile(r"```|`[^`\n]{12,}`")
MAX_LINE_CHARS = 320
MAX_SENTENCES = 2


class SettlerLineRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    template_id: str = Field(min_length=1, max_length=64)
    speaker: str = Field(min_length=1, max_length=32)
    age_band: str | None = Field(default=None, max_length=32)
    locale: str = Field(default="ar", pattern="^(ar|en)$")
    building_name: str = Field(min_length=1, max_length=80)
    sensor_name: str = Field(min_length=1, max_length=80)
    building_terms: list[str] = Field(min_length=1, max_length=12)
    sensor_terms: list[str] = Field(min_length=1, max_length=12)
    problem_hint: str = Field(default="", max_length=300)


def count_sentences(text: str) -> int:
    """Counts non-empty sentence-like segments separated by punctuation or newlines."""
    parts = [p.strip() for p in _SENTENCE_SPLIT_RE.split(text) if p.strip()]
    return len(parts)


def validate_settler_line(
    text: str,
    building_terms: list[str],
    sensor_terms: list[str],
    max_sentences: int = MAX_SENTENCES,
) -> tuple[bool, str]:
    """Checks required template terms, sentence count, and text-only constraints."""
    cleaned = text.strip()
    if not cleaned:
        return False, "empty"
    if _CODE_FENCE_RE.search(cleaned):
        return False, "contains_code"
    if len(cleaned) > MAX_LINE_CHARS:
        return False, "too_long_chars"
    if count_sentences(cleaned) > max_sentences:
        return False, "too_many_sentences"

    low = cleaned.lower()
    has_building = any(t.strip() and t.strip().lower() in low for t in building_terms)
    if not has_building:
        return False, "missing_building_term"
    has_sensor = any(t.strip() and t.strip().lower() in low for t in sensor_terms)
    if not has_sensor:
        return False, "missing_sensor_term"
    return True, "ok"


def build_settler_line_messages(req: SettlerLineRequest) -> list[dict[str, str]]:
    persona = PERSONA_BRIEFS.get(req.speaker.lower(), f"{req.speaker}: camp settler.")
    lang_line = (
        "Write in simple, natural Egyptian Arabic (عامية مصرية), NOT formal MSA."
        if req.locale == "ar"
        else "Write in simple, natural English."
    )
    age_note = f"Audience age band: {req.age_band}." if req.age_band else "Audience: kid learning coding."
    system = (
        "You write ONE very short in-game character announcement (1 to 2 short sentences max, text only, no code). "
        "Describe the problem in character; NEVER give the solution or code. "
        f"{lang_line} {age_note} Character: {persona}"
    )
    user = (
        f"Template: {req.template_id}\n"
        f"Building: {req.building_name} (MUST include one of: {', '.join(req.building_terms)})\n"
        f"Sensor/condition: {req.sensor_name} (MUST include one of: {', '.join(req.sensor_terms)})\n"
        f"Problem: {req.problem_hint or 'needs a building rule'}\n"
        "Output ONLY the character's line (<= 2 sentences, no quotes around the whole line)."
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]


async def write_settler_line(provider: Provider, req: SettlerLineRequest) -> dict[str, Any]:
    parts: list[str] = []
    async for chunk in provider.stream(build_settler_line_messages(req), []):
        if isinstance(chunk, TextChunk) and chunk.text:
            parts.append(chunk.text)
    raw = "".join(parts).strip().strip('"').strip("“”")
    ok, reason = validate_settler_line(raw, req.building_terms, req.sensor_terms)
    return {
        "template_id": req.template_id,
        "speaker": req.speaker,
        "text": raw if ok else "",
        "valid": ok,
        "reason": reason,
        "source": "llm" if ok else "rejected",
    }
