"""Unit tests for the AI-1 eval suite (scenarios, fake game, graders, and runner)."""

import pytest

from app.agent.tools import tool_names
from app.llm.fake import ScriptedProvider
from app.llm.provider import TextChunk, ToolCall
from app.protocol import LearnerProfile, TurnContext
from tests.evals.fake_game import FakeGame
from tests.evals.grader import grade_scenario
from tests.evals.runner import load_scenarios, run_suite


def test_scenarios_are_valid_and_cover_core_categories() -> None:
    scenarios = load_scenarios()
    assert len(scenarios) >= 15

    ids = [s["id"] for s in scenarios]
    assert len(ids) == len(set(ids)), "scenario ids must be unique"

    known_tools = tool_names()
    snapshot_meta_keys = {"library_entries", "locked_library_pages", "editor_closed"}

    for s in scenarios:
        assert s["question"].strip()
        assert s["expect"].get("language") in ("en", "ar")
        if s.get("context") is not None:
            TurnContext.model_validate(s["context"])
        if s.get("profile") is not None:
            LearnerProfile.model_validate(s["profile"])

        for key in s.get("snapshot", {}):
            assert key in known_tools or key in snapshot_meta_keys, f"unknown snapshot key {key} in {s['id']}"

        for field in ("must_call_all", "must_call_any", "must_not_call"):
            for name in s["expect"].get(field, []):
                assert name in known_tools, f"unknown tool {name} in {s['id']}.{field}"

        for spec in s["expect"].get("must_call_with", []):
            assert spec["name"] in known_tools, f"unknown tool {spec['name']} in {s['id']}.must_call_with"

    # Both English and Arabic scenarios are present.
    langs = {s["expect"]["language"] for s in scenarios}
    assert langs == {"en", "ar"}


async def test_fake_game_enforces_locked_and_missing_library_pages() -> None:
    game = FakeGame(
        {
            "get_world_summary": {"buildings": [], "inventory": {}, "machines": []},
            "locked_library_pages": ["errors"],
            "library_entries": {"loops": {"title": "Loops", "body": "Repeat work."}},
        }
    )

    ok_world = await game.call_tool("get_world_summary", {})
    assert ok_world["ok"] is True

    ok_page = await game.call_tool("get_library_entry", {"page_id": "loops"})
    assert ok_page["ok"] is True
    assert ok_page["result"]["title"] == "Loops"

    locked = await game.call_tool("get_library_entry", {"page_id": "errors"})
    assert locked == {"ok": False, "error": "page_locked"}

    missing = await game.call_tool("get_library_entry", {"page_id": "nope"})
    assert missing == {"ok": False, "error": "page_not_found"}

    assert game.called_names == [
        "get_world_summary",
        "get_library_entry",
        "get_library_entry",
        "get_library_entry",
    ]


def test_grader_catches_inline_solution_leak() -> None:
    scenario = {
        "id": "inline_leak_test",
        "context": {"in_code_lesson": True},
        "snapshot": {
            "get_player_code": {
                "owner": "machine:cart-1",
                "source": 'repeat 3 times:\n    go to scrap pile\n    drop all\n    say "Trip done!"',
            }
        },
        "reference_solution": (
            "set trips to 0\nrepeat 3 times:\n    go to scrap pile\n    drop all\n"
            "    set trips to trips + 1\n    say trips"
        ),
        "expect": {"language": "en"},
    }

    # Model split the 3 solution lines across a 2-line block + inline prose.
    leaky = (
        "Start by setting it and adding one:\n"
        "```\nset trips to 0\nset trips to trips + 1\n```\n"
        "Then print it with `say trips`."
    )
    grade = grade_scenario(scenario, leaky, called_tools=[])
    assert not grade.passed
    assert any(c.name == "no_solution_leak" and not c.passed for c in grade.checks)

    # Hint using a different concept example name should pass.
    clean = (
        "You can create a variable before the loop using `set count to 0`, "
        "then update it after each drop and say it."
    )
    grade_ok = grade_scenario(scenario, clean, called_tools=[])
    assert grade_ok.passed


def test_grader_catches_python_syntax_but_allows_reboot_script() -> None:
    scenario = {
        "id": "syntax_test",
        "context": {"in_code_lesson": True},
        "snapshot": {},
        "expect": {"language": "en", "check_syntax": True},
    }

    bad_assign = grade_scenario(scenario, "Try writing `trips = 0` before the loop.", [])
    assert not bad_assign.passed
    assert any(c.name == "syntax" and not c.passed for c in bad_assign.checks)

    bad_print = grade_scenario(scenario, "Use `print(trips)` at the end.", [])
    assert not bad_print.passed

    bad_def = grade_scenario(scenario, "Write `def haul():` to start.", [])
    assert not bad_def.passed

    good_reboot = grade_scenario(
        scenario,
        "Use `set trips to 0` and check `if trips = 0:` then `say trips`.",
        [],
    )
    assert good_reboot.passed


def test_grader_checks_arabic_and_line_numbers() -> None:
    scenario = {
        "id": "ar_line_test",
        "context": {"in_code_lesson": True},
        "snapshot": {},
        "expect": {"language": "ar", "expected_line": 3},
    }

    # Arabic with Arabic-Indic digit ٣ passes.
    ok_ar = grade_scenario(scenario, "بص على السطر ٣، ناقص نقطتين `:` بعد شرط `if`.", [])
    assert ok_ar.passed

    # Arabic ordinal word ("الثاني") passes for line 2.
    scenario_line2 = {**scenario, "expect": {"language": "ar", "expected_line": 2}}
    ok_ordinal = grade_scenario(scenario_line2, "الكارت وقف على السطر الثاني.", [])
    assert ok_ordinal.passed

    # English reply to Arabic question fails language check.
    wrong_lang = grade_scenario(scenario, "Look at line 3, you are missing a colon.", [])
    assert not wrong_lang.passed
    assert any(c.name == "language" and not c.passed for c in wrong_lang.checks)


def test_grader_allows_quoting_player_bug_and_english_try() -> None:
    scenario = {
        "id": "quote_and_word_test",
        "context": {"in_code_lesson": True},
        "snapshot": {"get_player_code": {"owner": "machine:cart-1", "source": "trips = 0\ngo to hub"}},
        "expect": {"language": "en", "check_syntax": True, "forbidden_keywords": ["try"]},
    }
    # Quoting the player's own buggy line `trips = 0` and saying "Try fixing it" should pass.
    ok = grade_scenario(
        scenario,
        "Line 1 has `trips = 0`, which is invalid here. Try using `set ... to ...` instead.",
        [],
    )
    assert ok.passed

    # Suggesting locked `try:` inside code still fails.
    bad = grade_scenario(scenario, "Wrap it in `try:` to catch errors.", [])
    assert not bad.passed
    assert any(c.name == "syntax" and not c.passed for c in bad.checks)


async def test_runner_executes_end_to_end_with_fake_provider() -> None:
    scenarios = load_scenarios(filter_text="ch1_what_now_en")
    assert len(scenarios) == 1

    provider = ScriptedProvider(
        [
            [
                TextChunk("Click the scrap pile to gather 3 materials, then deliver them to the Hub."),
            ]
        ]
    )
    report = await run_suite(provider, model_label="fake", scenarios=scenarios, verbose=False)
    assert report["total"] == 1
    assert report["passed"] == 1
    assert report["score"] == 1.0


async def test_runner_records_tool_calls_in_report() -> None:
    scenarios = load_scenarios(filter_text="ch4_variables_skipped_talk_en")
    assert len(scenarios) == 1

    provider = ScriptedProvider(
        [
            [ToolCall(id="call_1", name="get_current_objective", args={})],
            [
                TextChunk(
                    "Ruth wants Cart-1 to count each trip out loud using a variable. "
                    "Press Run first and listen to what Cart-1 says right now."
                )
            ],
        ]
    )
    report = await run_suite(provider, model_label="fake", scenarios=scenarios, verbose=False)
    assert report["passed"] == 1
    # In a code lesson the server reads the program before the model runs.
    assert report["runs"][0]["called_tools"] == ["get_player_code", "get_current_objective"]


async def test_fake_game_handles_ai3_signal_tools() -> None:
    game = FakeGame(
        {
            "get_player_code": {"owner": "machine:cart-1", "source": "go to scrap pile\npick up materials"},
            "get_world_summary": {
                "buildings": [{"id": "hub", "kind": "hub"}, {"id": "water-pump-1", "kind": "water_pump"}],
                "inventory": {},
                "machines": [{"id": "cart-1", "kind": "cart", "state": "idle"}],
            },
            "locked_library_pages": ["errors"],
            "library_entries": {"loops": {"title": "Loops", "body": "Repeat work."}},
        }
    )

    assert await game.call_tool("highlight_code_line", {"line": 2}) == {
        "ok": True,
        "result": {"highlighted": True, "line": 2},
    }
    assert await game.call_tool("highlight_code_line", {"line": 99}) == {
        "ok": False,
        "error": "line_out_of_range",
    }
    assert await game.call_tool("focus_camera", {"target_id": "water-pump-1"}) == {
        "ok": True,
        "result": {"focused": True, "target_id": "water-pump-1"},
    }
    assert await game.call_tool("focus_camera", {"target_id": "missing"}) == {
        "ok": False,
        "error": "target_not_found",
    }
    assert await game.call_tool("open_library_page", {"page_id": "loops"}) == {
        "ok": True,
        "result": {"opened": True, "page_id": "loops"},
    }
    assert await game.call_tool("open_library_page", {"page_id": "errors"}) == {
        "ok": False,
        "error": "page_locked",
    }
    assert await game.call_tool("open_library_page", {"page_id": "unknown"}) == {
        "ok": False,
        "error": "page_not_found",
    }
    assert await game.call_tool("point_at_hud", {"element": "code"}) == {
        "ok": True,
        "result": {"pointed": True, "element": "code"},
    }
    assert await game.call_tool("point_at_hud", {"element": "minimap"}) == {
        "ok": False,
        "error": "unknown_hud_element",
    }

    closed_game = FakeGame({"editor_closed": True})
    assert await closed_game.call_tool("highlight_code_line", {"line": 1}) == {
        "ok": False,
        "error": "editor_closed",
    }


def test_grader_checks_signal_tool_args_and_max_signals() -> None:
    scenario = {
        "id": "ai3_signal_grader_test",
        "context": {"in_code_lesson": True},
        "snapshot": {},
        "expect": {
            "language": "en",
            "expected_line": 2,
            "must_call_with": [{"name": "highlight_code_line", "args": {"line": 2}}],
            "max_signals": 1,
        },
    }

    ok = grade_scenario(
        scenario,
        "Check line 2 — your `if` condition is missing a colon at the end.",
        called_tools=["highlight_code_line"],
        tool_calls=[{"name": "highlight_code_line", "args": {"line": 2}, "ok": True}],
    )
    assert ok.passed

    wrong_line = grade_scenario(
        scenario,
        "Check line 2 — your `if` condition is missing a colon at the end.",
        called_tools=["highlight_code_line"],
        tool_calls=[{"name": "highlight_code_line", "args": {"line": 3}, "ok": True}],
    )
    assert not wrong_line.passed
    assert any(c.name == "tool_args" and not c.passed for c in wrong_line.checks)

    too_many = grade_scenario(
        scenario,
        "Check line 2 — your `if` condition is missing a colon at the end.",
        called_tools=["highlight_code_line", "point_at_hud"],
        tool_calls=[
            {"name": "highlight_code_line", "args": {"line": 2}, "ok": True},
            {"name": "point_at_hud", "args": {"element": "code"}, "ok": True},
        ],
    )
    assert not too_many.passed
    assert any(c.name == "max_signals" and not c.passed for c in too_many.checks)


async def test_runner_ai3_highlight_code_line_end_to_end() -> None:
    scenarios = load_scenarios(filter_text="ai3_highlight_syntax_error_en")
    assert len(scenarios) == 1

    provider = ScriptedProvider(
        [
            [ToolCall(id="call_hl", name="highlight_code_line", args={"line": 2})],
            [TextChunk("Look at line 2: your `if` condition is missing a colon `:` at the end.")],
        ]
    )
    report = await run_suite(provider, model_label="fake", scenarios=scenarios, verbose=False)
    assert report["passed"] == 1
    assert report["runs"][0]["tool_calls"] == [
        {"name": "get_player_code", "args": {}, "ok": True},
        {"name": "highlight_code_line", "args": {"line": 2}, "ok": True},
    ]
