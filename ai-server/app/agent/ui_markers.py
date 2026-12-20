"""UI markers: visual actions written inside the reply text instead of tool calls.

With tools, the model spends a whole call asking for a highlight (a visual tool returns nothing it
needs) and a second call writing the reply. With markers it writes the reply once, e.g.
"Check line 3. [[highlight:3]]"; MarkerFilter strips every marker from the stream before the
player sees it and turns valid ones into the same tool calls, run when the reply is approved.

Enabled by ASSISTANT_UI_MARKERS. Anything that looks like a marker is removed, even malformed
("[highlight 3]"), so a slip never reaches the player; only well-formed ones become actions.
"""

from __future__ import annotations

import re
from collections.abc import Awaitable, Callable
from typing import Any

from app.llm.provider import ToolCall

MAX_ACTIONS = 3
# A "[" is held back until it closes, a line ends, or this many characters pass.
MAX_MARKER_CHARS = 80
HUD_ELEMENTS = frozenset({"build", "library", "code", "goal"})

KINDS = ("highlight", "camera", "hud", "library")
# Strict form the model is told to write.
_STRICT = re.compile(r"^\[\[\s*(highlight|camera|hud|library)\s*:\s*([^\[\]\s]+)\s*\]\]$", re.IGNORECASE)
# Anything that merely looks like one: stripped, never shown.
_LOOSE = re.compile(r"^\[\[?\s*(highlight|camera|hud|library)\b[^\[\]\n]*\]?\]?$", re.IGNORECASE)
_ANY_DOUBLE = re.compile(r"^\[\[[^\[\]\n]*\]\]$")


def marker_action(kind: str, value: str) -> tuple[str, dict[str, Any]] | None:
    kind = kind.lower()
    if kind == "highlight":
        return ("highlight_code_line", {"line": int(value)}) if value.isdigit() and int(value) >= 1 else None
    if kind == "camera":
        return "focus_camera", {"target_id": value}
    if kind == "hud":
        return ("point_at_hud", {"element": value.lower()}) if value.lower() in HUD_ELEMENTS else None
    if kind == "library":
        return "open_library_page", {"page_id": value}
    return None


def classify(segment: str) -> tuple[bool, tuple[str, dict[str, Any]] | None]:
    """(strip it?, action or None) for a held-back segment that starts with "["."""
    strict = _STRICT.match(segment)
    if strict:
        return True, marker_action(strict.group(1), strict.group(2))
    if _LOOSE.match(segment) or _ANY_DOUBLE.match(segment):
        return True, None
    return False, None


class MarkerFilter:
    """Sits between the model stream and the code filter. Passes text through, holds back a
    possible marker until it can tell, and collects the actions.

    Whitespace is only touched next to a removed marker: the spaces before it go, and a marker
    at the start of a line also takes the spaces and line break after it. Everything else (code
    indentation included) passes through unchanged."""

    def __init__(self, emit: Callable[[str], Awaitable[None]]) -> None:
        self._emit = emit
        self._held = ""
        self._spaces = ""  # spaces/tabs not sent yet: they are dropped if a marker follows
        self._last = ""  # last character sent ("" before any)
        self._skip_spaces = False  # just removed a marker: drop the spaces after it
        self._skip_newline = False  # ...and it was alone on its line: drop the line break too
        self._out: list[str] = []
        self.calls: list[ToolCall] = []
        self.stripped = 0

    async def feed(self, text: str) -> None:
        for ch in text:
            if self._held:
                self._held += ch
                if self._decidable(ch):
                    self._settle()
            elif ch == "[":
                self._held = ch
            else:
                self._plain(ch)
        await self._flush()

    async def close(self) -> None:
        if self._held:
            self._settle()
        if not self._skip_spaces:
            self._send(self._spaces)
        self._spaces = ""
        await self._flush()

    def _plain(self, ch: str) -> None:
        if ch in " \t":
            if not self._skip_spaces:
                self._spaces += ch
            return
        if ch == "\n" and self._skip_newline:
            self._skip_spaces = self._skip_newline = False
            return
        self._skip_spaces = self._skip_newline = False
        self._send(self._spaces + ch)
        self._spaces = ""

    def _send(self, text: str) -> None:
        if text:
            self._out.append(text)
            self._last = text[-1]

    async def _flush(self) -> None:
        if self._out:
            text = "".join(self._out)
            self._out.clear()
            await self._emit(text)

    def _decidable(self, ch: str) -> bool:
        held = self._held
        if ch == "\n" or len(held) >= MAX_MARKER_CHARS:
            return True
        if held == "[[":
            return False
        if held.startswith("[["):
            return held.endswith("]]")
        return ch == "]"

    def _settle(self) -> None:
        held, self._held = self._held, ""
        tail = "\n" if held.endswith("\n") else ""
        segment = held[: len(held) - len(tail)]
        strip, action = classify(segment)
        if not strip:
            self._skip_spaces = self._skip_newline = False
            self._send(self._spaces + segment)
            self._spaces = ""
            if tail:
                self._plain(tail)
            return
        self.stripped += 1
        if action is not None and len(self.calls) < MAX_ACTIONS:
            name, args = action
            if not any(c.name == name and c.args == args for c in self.calls):
                self.calls.append(ToolCall(id=f"marker_{len(self.calls)}", name=name, args=args))
        # The spaces before a marker go; the ones after it then separate the surrounding words.
        # A marker at the start of a line also takes the spaces and line break after it.
        alone = self._last in ("", "\n")
        self._spaces = ""
        self._skip_spaces = alone
        self._skip_newline = alone
        if tail:
            self._plain(tail)
