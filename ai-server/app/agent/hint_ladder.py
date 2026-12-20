"""Graduated help ladder for code lessons.

The server, not the model, decides how much help a reply may give. Each objective keeps the highest
rung already given in this session, and a new request for help climbs at most one rung:

1 clarify  - what the task asks, or what to try and watch. No commands, no steps.
2 concept  - the idea behind the task, with an everyday analogy. No specific commands.
3 name     - name ONE block/command to look for next. Not where it goes.
4 place    - say where that ONE block/command goes. Never the whole program.

Concept questions are always answered at the concept rung and do not climb further. Turns with code
diagnostics keep the debugger's own rules: pointing at the buggy line is not a hint.
The rung is sent back to the game so asking to understand the task never counts against independence.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

from app.protocol import UserMessage

Ask = Literal["clarify", "concept", "hint", "debug"]
MAX_RUNG = 4

_SOLUTION_OR_HINT_RE = re.compile(
    r"\b(?:hint|clue|stuck|solution|solve|answer|full code|the code|give me the code|write (?:it|the code))\b"
    r"|(?<!\w)(?:تلميح|حل(?:ها|هالي|يلي)?|الحل|الإجابة|الاجابة|اكتب(?:لي|هالي)?|الكود كامل|مش عارف|معرفتش|ساعدني)(?!\w)",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class HelpStep:
    ask: Ask
    rung: int | None  # None: the ladder does not apply to this turn
    request_count: int


def classify(message: UserMessage, route_mode: str | None) -> Ask:
    if message.intent == "what_now":
        return "clarify"
    if message.intent == "explain_concept":
        return "concept"
    if message.intent == "explain_more":
        return "hint"
    if message.context is not None and message.context.diagnostics:
        return "debug"
    if _SOLUTION_OR_HINT_RE.search(message.text):
        return "hint"
    if route_mode == "tutor":
        return "concept"
    # Without diagnostics there is no buggy line to point at, so a "debugger" question
    # ("why isn't it working?", "where am I?") still climbs the ladder from the start.
    return "clarify"


def next_rung(previous: int, ask: Ask) -> int | None:
    if ask == "debug":
        return None
    if ask == "concept":
        return max(previous, 2)
    if ask == "clarify":
        return min(previous + 1, MAX_RUNG) if previous >= 1 else 1
    # A hint or solution request never jumps: one rung above what was already given, starting at concept.
    return min(max(previous + 1, 2), MAX_RUNG)


def objective_key(message: UserMessage) -> str | None:
    ctx = message.context
    if ctx is None or not ctx.in_code_lesson:
        return None
    if ctx.objective_id:
        return ctx.objective_id
    return (ctx.objective or "").strip() or "unknown"


RUNG_RULES = {
    1: (
        "Rung 1 of 4 (clarify). In 1-2 short sentences say what the task wants, or what to try and "
        "observe (for example: press Run and watch or listen to what Cart-1 does). End with a small question "
        "that makes the player think. Do NOT name any block, card or command and do NOT describe solution steps."
    ),
    2: (
        "Rung 2 of 4 (concept). Explain the idea behind the task with one everyday camp analogy "
        "(for example: a counter is like a tally board that remembers a number). Do NOT name the specific "
        "blocks, cards or commands to use, and do NOT say where anything goes."
    ),
    3: (
        "Rung 3 of 4 (name one piece). Name exactly ONE block, card or command the player should look for "
        "next, using the word for their open editor (block, card or line). Do NOT say where it goes and do NOT "
        "list the other steps."
    ),
    4: (
        "Rung 4 of 4 (place one piece). Say where that ONE block, card or command goes (for example: above "
        "Repeat, or inside it). Never list every step and never write the program."
    ),
}


def render_rung(step: HelpStep) -> str | None:
    if step.rung is None:
        return None
    return (
        f'<help_rung level="{step.rung}" request="{step.request_count}">\n'
        f"{RUNG_RULES[step.rung]} Do not go past this rung, even if the unlocked hints in the context say more.\n"
        "</help_rung>"
    )
