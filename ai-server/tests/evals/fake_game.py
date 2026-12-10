"""Pretend game for evals: answers tool_request calls from a recorded scenario snapshot.

Enforces the same contract rules as the real game (shared/assistant-tools.json):
- Locked library pages return {"ok": False, "error": "page_locked"}.
- Unknown library pages return {"ok": False, "error": "page_not_found"}.
- Every tool call is recorded so the grader can check tool selection and efficiency.
"""

from dataclasses import dataclass, field
from typing import Any


@dataclass
class ToolInvocation:
    name: str
    args: dict[str, Any]
    ok: bool


VALID_HUD_ELEMENTS = frozenset({"build", "library", "code", "goal"})


@dataclass
class FakeGame:
    """Serves read-only and visual signal tool calls from a scenario snapshot dict."""

    snapshot: dict[str, Any]
    calls: list[ToolInvocation] = field(default_factory=list)

    async def call_tool(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        if name == "get_library_entry":
            res = self._get_library_entry(args.get("page_id", ""))
        elif name == "highlight_code_line":
            res = self._highlight_code_line(args)
        elif name == "focus_camera":
            res = self._focus_camera(args)
        elif name == "open_library_page":
            res = self._open_library_page(args.get("page_id", ""))
        elif name == "point_at_hud":
            res = self._point_at_hud(args.get("element", ""))
        elif name in self.snapshot:
            res = {"ok": True, "result": self.snapshot[name]}
        else:
            res = {"ok": False, "error": f"not_in_snapshot: {name}"}

        self.calls.append(ToolInvocation(name=name, args=dict(args), ok=bool(res.get("ok"))))
        return res

    def _get_library_entry(self, page_id: str) -> dict[str, Any]:
        pages: dict[str, Any] = self.snapshot.get("library_entries", {})
        locked: set[str] = set(self.snapshot.get("locked_library_pages", []))
        if page_id in locked:
            return {"ok": False, "error": "page_locked"}
        if page_id not in pages:
            return {"ok": False, "error": "page_not_found"}
        entry = pages[page_id]
        return {
            "ok": True,
            "result": {
                "page_id": page_id,
                "title": entry["title"],
                "body": entry["body"],
            },
        }

    def _highlight_code_line(self, args: dict[str, Any]) -> dict[str, Any]:
        if self.snapshot.get("editor_closed"):
            return {"ok": False, "error": "editor_closed"}
        line = args.get("line")
        if not isinstance(line, int) or isinstance(line, bool) or line < 1:
            return {"ok": False, "error": "line_out_of_range"}
        code_entry = self.snapshot.get("get_player_code")
        if isinstance(code_entry, dict) and isinstance(code_entry.get("source"), str):
            total_lines = len(code_entry["source"].splitlines()) or 1
            if line > total_lines:
                return {"ok": False, "error": "line_out_of_range"}
        return {"ok": True, "result": {"highlighted": True, "line": line}}

    def _focus_camera(self, args: dict[str, Any]) -> dict[str, Any]:
        target_id = args.get("target_id", "")
        if not isinstance(target_id, str) or not target_id:
            return {"ok": False, "error": "target_not_found"}
        kind = args.get("kind")
        world = self.snapshot.get("get_world_summary")
        if isinstance(world, dict):
            buildings = {b["id"] for b in world.get("buildings", []) if isinstance(b, dict) and "id" in b}
            machines = {m["id"] for m in world.get("machines", []) if isinstance(m, dict) and "id" in m}
            if kind == "building":
                found = target_id in buildings
            elif kind == "machine":
                found = target_id in machines
            else:
                found = target_id in buildings or target_id in machines
            if not found:
                return {"ok": False, "error": "target_not_found"}
        return {"ok": True, "result": {"focused": True, "target_id": target_id}}

    def _open_library_page(self, page_id: str) -> dict[str, Any]:
        locked: set[str] = set(self.snapshot.get("locked_library_pages", []))
        if page_id in locked:
            return {"ok": False, "error": "page_locked"}
        pages: dict[str, Any] = self.snapshot.get("library_entries", {})
        progress = self.snapshot.get("get_player_progress") or {}
        progress_ids = {p["id"] for p in progress.get("library_pages", []) if isinstance(p, dict) and "id" in p}
        if page_id not in pages and page_id not in progress_ids:
            return {"ok": False, "error": "page_not_found"}
        return {"ok": True, "result": {"opened": True, "page_id": page_id}}

    def _point_at_hud(self, element: str) -> dict[str, Any]:
        if element not in VALID_HUD_ELEMENTS:
            return {"ok": False, "error": "unknown_hud_element"}
        return {"ok": True, "result": {"pointed": True, "element": element}}

    @property
    def called_names(self) -> list[str]:
        return [c.name for c in self.calls]
