"""Streams reply text and holds each ``` code block until it closes, so it can be checked first.

During a code lesson, a block with more code lines than allowed is never sent: the filter raises
CodeTooLong (the loop regenerates), or, in replace mode, sends a short note in its place.
"""

from collections.abc import Awaitable, Callable
import re

FENCE = "```"
REPLACED_NOTE = "\n(HUB removed a long code example. Try writing that part yourself!)\n"
_INLINE_CODE_LIST_LINE_RE = re.compile(r"^\s*(?:(?:\d+|[\u0660-\u0669]+)[.)]|[-*•])\s*`([^`\n]+)`\s*$")


class CodeTooLong(Exception):
    pass


class CodeBlockFilter:
    def __init__(
        self,
        emit: Callable[[str], Awaitable[None]],
        max_lines: int | None,
        replace: bool = False,
        allowed_lines: set[str] | None = None,
    ) -> None:
        self._emit = emit
        self._max_lines = max_lines
        self._replace = replace
        # Normalised lines of the player's own code: quoting them back is not giving a solution.
        self._allowed = allowed_lines or set()
        # The limit is per reply, not per block: three 1-line blocks are still a 3-line program.
        self._used_lines = 0
        self._prose_parts: list[str] = []
        self._buffer = ""
        self._inside = False

    async def feed(self, text: str) -> None:
        self._buffer += text
        await self._drain(final=False)

    async def close(self) -> None:
        await self._drain(final=True)
        if self._max_lines is not None and not self._replace and self._prose_parts:
            inline_cmds = inline_code_list_lines("".join(self._prose_parts))
            new_cmds = [cmd for cmd in inline_cmds if normalize_line(cmd) not in self._allowed]
            if self._used_lines + len(new_cmds) > self._max_lines:
                raise CodeTooLong

    async def _drain(self, final: bool) -> None:
        while self._buffer:
            if not self._inside:
                start = self._buffer.find(FENCE)
                if start == -1:
                    # A trailing ` or `` may be the start of a fence split across chunks.
                    keep = 0 if final else _trailing_backticks(self._buffer)
                    out = self._buffer[: len(self._buffer) - keep]
                    if out:
                        if self._max_lines is not None:
                            self._prose_parts.append(out)
                        await self._emit(out)
                    self._buffer = self._buffer[len(out) :]
                    return
                if start > 0:
                    prose = self._buffer[:start]
                    if self._max_lines is not None:
                        self._prose_parts.append(prose)
                    await self._emit(prose)
                self._buffer = self._buffer[start:]
                self._inside = True
            else:
                end = self._buffer.find(FENCE, len(FENCE))
                if end == -1:
                    if final:  # unterminated block at the end of the reply
                        block, self._buffer, self._inside = self._buffer, "", False
                        await self._emit_block(block)
                    return
                block = self._buffer[: end + len(FENCE)]
                self._buffer = self._buffer[end + len(FENCE) :]
                self._inside = False
                await self._emit_block(block)

    async def _emit_block(self, block: str) -> None:
        lines = code_lines(block)
        if self._max_lines is not None and not self._quotes_player_code(lines):
            if self._used_lines + len(lines) > self._max_lines:
                if not self._replace:
                    raise CodeTooLong
                await self._emit(REPLACED_NOTE)
                return
            self._used_lines += len(lines)
        await self._emit(block)

    def _quotes_player_code(self, lines: list[str]) -> bool:
        return bool(self._allowed) and all(normalize_line(line) in self._allowed for line in lines)


def code_lines(block: str) -> list[str]:
    """Non-empty code lines in a fenced block. The first line after the fence is a language tag."""
    inner = block[len(FENCE) :]
    if inner.endswith(FENCE):
        inner = inner[: -len(FENCE)]
    if "\n" not in inner:
        return [inner] if inner.strip() else []
    return [line for line in inner.split("\n")[1:] if line.strip()]


def count_code_lines(block: str) -> int:
    return len(code_lines(block))


def normalize_line(line: str) -> str:
    """Ignore indentation, repeated spaces, case and comments when comparing code lines."""
    return " ".join(line.split("#", 1)[0].split()).lower()


def inline_code_list_lines(text: str) -> list[str]:
    """Extract commands written as numbered/bulleted inline-code list items (e.g. '1. `go to hub`')."""
    out: list[str] = []
    for line in text.splitlines():
        m = _INLINE_CODE_LIST_LINE_RE.match(line)
        if m:
            out.append(m.group(1))
    return out


def player_code_lines(source: str) -> set[str]:
    return {n for n in (normalize_line(line) for line in source.split("\n")) if n}


def _trailing_backticks(text: str) -> int:
    for n in (2, 1):
        if text.endswith("`" * n):
            return n
    return 0
