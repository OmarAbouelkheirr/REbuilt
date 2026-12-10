from app.agent.tools import load_contract, tool_definitions, tool_names

# Read-only tools (AI-1) + visual signal tools (AI-3). Keep in sync with README / AI_PLAN.md.
EXPECTED_READ_TOOLS = {
    "get_current_objective",
    "get_objective_hints",
    "get_player_code",
    "get_code_diagnostics",
    "get_runtime_trace",
    "get_world_summary",
    "get_player_progress",
    "get_library_entry",
}

EXPECTED_SIGNAL_TOOLS = {
    "highlight_code_line",
    "focus_camera",
    "open_library_page",
    "point_at_hud",
}

EXPECTED_TOOLS = EXPECTED_READ_TOOLS | EXPECTED_SIGNAL_TOOLS


def test_contract_has_all_ai3_tools():
    assert tool_names() == EXPECTED_TOOLS


def test_every_tool_has_schemas():
    for tool in load_contract()["tools"]:
        assert tool["description"], tool["name"]
        assert tool["input_schema"]["type"] == "object", tool["name"]
        assert "output_schema" in tool, tool["name"]


def test_tool_definitions_are_openai_style():
    defs = tool_definitions()
    assert len(defs) == len(EXPECTED_TOOLS)
    for d in defs:
        assert d["type"] == "function"
        assert set(d["function"]) == {"name", "description", "parameters"}


def test_signal_tool_schemas_match_game_ui_contract():
    by_name = {tool["name"]: tool for tool in load_contract()["tools"]}

    hl = by_name["highlight_code_line"]["input_schema"]
    assert "line" in hl["required"]
    assert hl["properties"]["line"]["type"] == "integer"
    assert hl["properties"]["line"]["minimum"] == 1

    cam = by_name["focus_camera"]["input_schema"]
    assert "target_id" in cam["required"]

    lib = by_name["open_library_page"]
    assert "page_id" in lib["input_schema"]["required"]
    assert "page_locked" in lib.get("errors", [])

    hud = by_name["point_at_hud"]["input_schema"]
    assert hud["required"] == ["element"]
    assert set(hud["properties"]["element"]["enum"]) == {"build", "library", "code", "goal"}


def test_no_tool_name_is_a_game_state_write_action():
    # AI-3 adds visual-only signals; code-edit / game-state mutations belong to later phases (AI-7).
    for name in tool_names():
        assert not name.startswith(("set_", "apply_", "suggest_", "edit_", "delete_", "create_")), name
