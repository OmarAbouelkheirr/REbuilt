"""Verifies ai-server/app/prompts/syntax.md only documents real REBOOT Script syntax."""

from pathlib import Path
import re

REPO_ROOT = Path(__file__).resolve().parents[2]
SYNTAX_MD = REPO_ROOT / "ai-server" / "app" / "prompts" / "syntax.md"
PARSER_TS = REPO_ROOT / "src" / "script" / "parser.ts"


def _extract_quoted_list(source: str, pattern: str) -> set[str]:
    match = re.search(pattern, source, re.DOTALL)
    assert match, f"Could not locate pattern in parser.ts: {pattern}"
    return {item.lower() for item in re.findall(r"'([^']+)'", match.group(1))}


def _extract_command_phrases(source: str) -> set[str]:
    match = re.search(r"COMMAND_PHRASES[^=]*=\s*\{(.*?)\n\};", source, re.DOTALL)
    assert match, "Could not locate COMMAND_PHRASES in parser.ts"
    return {p.lower() for p in re.findall(r"'([^']+)'", match.group(1))}


def _extract_resource_words(source: str) -> set[str]:
    match = re.search(r"RESOURCE_WORDS[^=]*=\s*\{(.*?)\n\};", source, re.DOTALL)
    assert match, "Could not locate RESOURCE_WORDS in parser.ts"
    return {w.lower() for w in re.findall(r"^\s*([a-zA-Z_]+)\s*:", match.group(1), re.MULTILINE)}


def _extract_syntax_table_snippets(markdown: str) -> list[str]:
    snippets: list[str] = []
    for line in markdown.splitlines():
        if not line.startswith("|"):
            continue
        if line.startswith("| Concept |") or line.startswith("|---|"):
            continue
        cols = [c.strip() for c in line.strip("|").split("|")]
        if len(cols) >= 2:
            snippets.extend(re.findall(r"`([^`]+)`", cols[1]))
    return snippets


def test_syntax_md_commands_and_keywords_match_parser():
    parser_src = PARSER_TS.read_text(encoding="utf-8")
    syntax_md = SYNTAX_MD.read_text(encoding="utf-8")

    block_keywords = _extract_quoted_list(parser_src, r"BLOCK_KEYWORDS\s*=\s*\[(.*?)\];")
    expr_keywords = _extract_quoted_list(parser_src, r"EXPR_KEYWORDS\s*=\s*new Set\(\[(.*?)\]\);")
    command_phrases = _extract_command_phrases(parser_src)
    person_orders = _extract_quoted_list(parser_src, r"PERSON_ORDERS\s*=\s*\[(.*?)\];")
    resource_words = _extract_resource_words(parser_src)

    # Multi-word block/header starters accepted directly by parser.ts
    extra_starters = {"on error", "else if", "when nadia returns", "when message"}
    valid_starters = (
        block_keywords
        | {p.split()[0] for p in command_phrases}
        | person_orders
        | extra_starters
        | {"and", "or", "not"}
    )
    operators = {">", "<", ">=", "<=", "=", "!="}

    snippets = _extract_syntax_table_snippets(syntax_md)
    assert snippets, "Expected code snippets in syntax.md table"

    # Function names defined as examples in the same table (e.g. `function haul(source, dest):`).
    example_funcs = {
        m.group(1).lower()
        for s in snippets
        if (m := re.match(r"^function\s+([a-z_][a-z0-9_]*)\s*\(", s.strip(), re.IGNORECASE))
    }

    for snippet in snippets:
        s = snippet.strip()
        if s in operators:
            continue
        lower = s.lower()
        # Strip quoted strings before inspecting identifier words
        no_str = re.sub(r'"[^"]*"', "", lower).strip()
        # Match leading keyword / dotted order / multi-word phrase
        if no_str.startswith(("nadia.",)):
            order = re.match(r"nadia\.[a-z_]+", no_str)
            assert order and order.group(0) in person_orders, f"Unknown person order in syntax.md: {s}"
            continue
        if any(no_str.startswith(prefix) for prefix in extra_starters):
            continue
        call_match = re.match(r"^([a-z_][a-z0-9_]*)\s*\(", no_str)
        if call_match and call_match.group(1) in example_funcs:
            continue
        first_word = re.match(r"[a-z_]+", no_str)
        assert first_word, f"Could not parse leading word of snippet: {s}"
        lead = first_word.group(0)
        assert lead in valid_starters, f"syntax.md mentions unknown keyword/command '{lead}' in `{s}`"

    # Ensure key features documented in syntax.md actually exist in parser.ts
    assert "nadia.explore" in person_orders and "nadia.explore" in syntax_md
    assert "nadia.bring" in person_orders and "nadia.bring" in syntax_md
    assert "nadia.found" in person_orders and "nadia.found" in syntax_md
    assert "when nadia returns:" in syntax_md
    assert "on error:" in syntax_md
    assert "battery_percent" in parser_src and "battery_percent" in syntax_md
    assert "is_night" in parser_src and "is_night" in syntax_md
    assert "is_day" in parser_src and "is_day" in syntax_md
    assert "in" in expr_keywords
    assert "materials" in resource_words and "supplies" in resource_words
