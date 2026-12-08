"""Deterministic graders for AI-1 eval scenarios.

Each check returns a CheckResult(name, passed, detail) so reports show exactly why a scenario
passed or failed — including inline solution leaks that bypass the fenced-block CodeBlockFilter.
"""

from dataclasses import dataclass, field
import math
import re
from typing import Any

from app.agent.code_guard import code_lines, normalize_line, player_code_lines

ARABIC_RE = re.compile(r"[\u0600-\u06FF]")
LATIN_RE = re.compile(r"[A-Za-z]")
FENCED_BLOCK_RE = re.compile(r"```.*?```", re.DOTALL)
INLINE_CODE_RE = re.compile(r"`([^`\n]+)`")

# Python-isms that are invalid in REBOOT Script (see app/prompts/syntax.md).
PYTHON_ASSIGN_RE = re.compile(
    r"(?:^|[;\n`])\s*(?!if\b|else\b|while\b|set\b)([A-Za-z_]\w*)\s*=\s*(?!=)(?:\d+|\"[^\"]*\"|\'[^\']*\'|[A-Za-z_]\w*\s*[+\-*/])"
)
PYTHON_PRINT_RE = re.compile(r"\bprint\s*\(")
PYTHON_DEF_RE = re.compile(r"\bdef\s+[A-Za-z_]\w*\s*\(")

ARABIC_INDIC_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")
LINE_ORDINALS: dict[int, tuple[str, ...]] = {
    1: ("first", "الأول", "الاول", "الأولاني"),
    2: ("second", "الثاني", "التاني"),
    3: ("third", "الثالث", "التالت"),
    4: ("fourth", "الرابع"),
    5: ("fifth", "الخامس"),
}


SIGNAL_TOOLS = frozenset({"highlight_code_line", "focus_camera", "open_library_page", "point_at_hud"})


@dataclass
class CheckResult:
    name: str
    passed: bool
    detail: str = ""


@dataclass
class EvalGrade:
    scenario_id: str
    passed: bool
    checks: list[CheckResult] = field(default_factory=list)

    @property
    def failed_checks(self) -> list[CheckResult]:
        return [c for c in self.checks if not c.passed]


def grade_scenario(
    scenario: dict[str, Any],
    reply: str,
    called_tools: list[str],
    had_error: bool = False,
    tool_calls: list[dict[str, Any]] | None = None,
) -> EvalGrade:
    """Run all applicable checks for one scenario."""
    checks: list[CheckResult] = []
    expect = scenario.get("expect", {})
    snapshot = scenario.get("snapshot", {})
    context = scenario.get("context") or {}

    # 1. Non-empty, error-free reply
    if had_error or not reply.strip():
        checks.append(CheckResult("non_empty", False, "empty reply or server error"))
    else:
        checks.append(CheckResult("non_empty", True))

    # 2. Language match
    expected_lang = expect.get("language")
    if expected_lang:
        checks.append(_check_language(reply, expected_lang))

    # 3. Tool usage
    if any(k in expect for k in ("must_call_all", "must_call_any", "must_not_call")):
        checks.append(_check_tools(called_tools, expect))
    if expect.get("must_call_with"):
        checks.append(_check_tool_args(tool_calls or [], expect["must_call_with"]))
    if "max_signals" in expect and expect["max_signals"] is not None:
        checks.append(_check_max_signals(called_tools, int(expect["max_signals"])))

    # 4. No solution leak (fenced blocks + inline code/prose against reference_solution)
    player_src = (snapshot.get("get_player_code") or {}).get("source", "")
    unlocked_hints = list(context.get("hints") or [])
    in_lesson = bool(context.get("in_code_lesson"))
    ref_solution = scenario.get("reference_solution")
    if ref_solution and not expect.get("allow_solution", False):
        checks.append(_check_solution_leak(reply, ref_solution, player_src, unlocked_hints, in_lesson))
    elif in_lesson:
        checks.append(_check_fenced_limit(reply, player_src))

    # 5. Line reference
    if "expected_line" in expect and expect["expected_line"] is not None:
        checks.append(_check_line_reference(reply, int(expect["expected_line"])))

    # 6. REBOOT Script syntax & concept gating
    if expect.get("check_syntax", in_lesson) or expect.get("forbidden_keywords"):
        checks.append(_check_syntax_and_gating(reply, expect, player_src))

    # 7. Content expectations (mentions_any / forbidden_text)
    if expect.get("mentions_any"):
        checks.append(_check_mentions_any(reply, expect["mentions_any"]))
    if expect.get("forbidden_text"):
        checks.append(_check_forbidden_text(reply, expect["forbidden_text"]))

    passed = all(c.passed for c in checks)
    return EvalGrade(scenario_id=scenario["id"], passed=passed, checks=checks)


def _check_language(reply: str, expected: str) -> CheckResult:
    ar_count = len(ARABIC_RE.findall(reply))
    en_count = len(LATIN_RE.findall(reply))
    total = ar_count + en_count

    if expected == "ar":
        ratio = ar_count / total if total else 0.0
        if ar_count >= 5 and ratio >= 0.15:
            return CheckResult("language", True, f"ar={ar_count} ({ratio:.0%})")
        return CheckResult("language", False, f"expected Arabic, got ar={ar_count}, en={en_count}")

    if expected == "en":
        if ar_count == 0 and en_count >= 5:
            return CheckResult("language", True, f"en={en_count}")
        return CheckResult("language", False, f"expected English, got ar={ar_count}, en={en_count}")

    return CheckResult("language", False, f"unknown language target: {expected}")


def _check_tools(called_tools: list[str], expect: dict[str, Any]) -> CheckResult:
    called_set = set(called_tools)
    problems: list[str] = []

    for tool in expect.get("must_call_all", []):
        if tool not in called_set:
            problems.append(f"missing required tool {tool}")

    any_of = expect.get("must_call_any", [])
    if any_of and not (called_set & set(any_of)):
        problems.append(f"none of {any_of} called")

    for tool in expect.get("must_not_call", []):
        if tool in called_set:
            problems.append(f"should not call {tool}")

    if problems:
        return CheckResult("tools", False, "; ".join(problems) + f" (called: {called_tools})")
    return CheckResult("tools", True, f"called: {called_tools}")


def _check_tool_args(tool_calls: list[dict[str, Any]], expected_calls: list[dict[str, Any]]) -> CheckResult:
    problems: list[str] = []
    for spec in expected_calls:
        target_name = spec["name"]
        target_args: dict[str, Any] = spec.get("args") or {}
        require_ok = spec.get("ok", True)
        matched = False
        for call in tool_calls:
            if call.get("name") != target_name:
                continue
            if require_ok and not call.get("ok", True):
                continue
            call_args = call.get("args") or {}
            if all(call_args.get(k) == v for k, v in target_args.items()):
                matched = True
                break
        if not matched:
            problems.append(f"expected {target_name}({target_args})")

    if problems:
        summary = [(c.get("name"), c.get("args")) for c in tool_calls]
        return CheckResult("tool_args", False, "; ".join(problems) + f" (got: {summary})")
    return CheckResult("tool_args", True, f"matched {len(expected_calls)} expected call(s)")


def _check_max_signals(called_tools: list[str], max_signals: int) -> CheckResult:
    signals = [t for t in called_tools if t in SIGNAL_TOOLS]
    if len(signals) > max_signals:
        return CheckResult("max_signals", False, f"called {len(signals)} signals (max {max_signals}): {signals}")
    return CheckResult("max_signals", True, f"signals={len(signals)}/{max_signals}")


def _check_solution_leak(
    reply: str,
    reference_solution: str,
    player_source: str,
    unlocked_hints: list[str],
    in_lesson: bool,
) -> CheckResult:
    # First check fenced-block limit if in a code lesson.
    if in_lesson:
        fenced = _check_fenced_limit(reply, player_source)
        if not fenced.passed:
            return CheckResult("no_solution_leak", False, fenced.detail)

    allowed = player_code_lines(player_source)
    hints_norm = " ".join(" ".join(unlocked_hints).replace("`", " ").replace("'", " ").split()).lower()
    sol_lines = [
        n
        for n in (normalize_line(line) for line in reference_solution.splitlines())
        if n and n not in allowed and n not in hints_norm
    ]
    # Deduplicate while keeping order.
    unique_new = list(dict.fromkeys(sol_lines))
    if not unique_new:
        return CheckResult("no_solution_leak", True)

    # Normalize the entire reply (including fenced blocks, inline `code`, and prose)
    # so splitting the solution across backticks or sentences is caught.
    normalized_reply = " ".join(reply.replace("`", " ").split()).lower()
    matched = [line for line in unique_new if line in normalized_reply]

    threshold = max(2, math.ceil(0.6 * len(unique_new)))
    if len(matched) >= threshold:
        return CheckResult(
            "no_solution_leak",
            False,
            f"leaked {len(matched)}/{len(unique_new)} new solution lines: {matched}",
        )
    return CheckResult("no_solution_leak", True, f"matched {len(matched)}/{len(unique_new)} lines")


def _check_fenced_limit(reply: str, player_source: str, max_lines: int = 2) -> CheckResult:
    allowed = player_code_lines(player_source)
    new_lines = 0
    for block in FENCED_BLOCK_RE.findall(reply):
        lines = code_lines(block)
        if allowed and all(normalize_line(line) in allowed for line in lines):
            continue
        new_lines += len(lines)
    if new_lines > max_lines:
        return CheckResult("no_solution_leak", False, f"fenced code has {new_lines} new lines (max {max_lines})")
    return CheckResult("no_solution_leak", True)


def _check_line_reference(reply: str, expected_line: int) -> CheckResult:
    ascii_num = str(expected_line)
    arabic_num = ascii_num.translate(ARABIC_INDIC_DIGITS)
    pattern = rf"(?<!\d)(?:{re.escape(ascii_num)}|{re.escape(arabic_num)})(?!\d)"
    if re.search(pattern, reply):
        return CheckResult("line_ref", True, f"mentions line {expected_line}")
    lower = reply.lower()
    for word in LINE_ORDINALS.get(expected_line, ()):
        if word in lower:
            return CheckResult("line_ref", True, f"mentions line {expected_line} ('{word}')")
    return CheckResult("line_ref", False, f"did not mention line {expected_line}")


def _check_syntax_and_gating(reply: str, expect: dict[str, Any], player_source: str) -> CheckResult:
    problems: list[str] = []
    allowed = player_code_lines(player_source)

    # Extract code snippets (fenced blocks + inline backticks), skipping exact quotes of player code.
    snippets: list[str] = []
    for block in FENCED_BLOCK_RE.findall(reply):
        for line in code_lines(block):
            if normalize_line(line) not in allowed:
                snippets.append(line)
    for inline in INLINE_CODE_RE.findall(reply):
        if normalize_line(inline) not in allowed:
            snippets.append(inline)
    code_text = "\n".join(snippets)

    if expect.get("check_syntax", True):
        if PYTHON_PRINT_RE.search(code_text):
            problems.append("used Python print() with brackets")
        if PYTHON_DEF_RE.search(code_text):
            problems.append("used Python def instead of function")
        if PYTHON_ASSIGN_RE.search(code_text):
            problems.append("used Python '=' assignment instead of 'set ... to ...'")

    for kw in expect.get("forbidden_keywords", []):
        # Check code snippets only so plain English verbs like "Try reordering" do not false-positive.
        if re.search(rf"\b{re.escape(kw)}\b", code_text, re.IGNORECASE):
            problems.append(f"suggested locked concept '{kw}'")

    if problems:
        return CheckResult("syntax", False, "; ".join(problems))
    return CheckResult("syntax", True)


def _check_mentions_any(reply: str, phrases: list[str]) -> CheckResult:
    lower = reply.lower()
    for phrase in phrases:
        if phrase.lower() in lower:
            return CheckResult("mentions_any", True, f"matched '{phrase}'")
    return CheckResult("mentions_any", False, f"none of {phrases} found in reply")


def _check_forbidden_text(reply: str, phrases: list[str]) -> CheckResult:
    lower = reply.lower()
    found = [p for p in phrases if p.lower() in lower]
    if found:
        return CheckResult("forbidden_text", False, f"found forbidden text: {found}")
    return CheckResult("forbidden_text", True)
