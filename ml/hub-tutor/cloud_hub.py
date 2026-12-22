"""Ask the real cloud HUB (ai-server, in-process) the same question, for side-by-side comparison.

Uses ai-server's own app, settings (.env), router, prompts and guard, over its /ws protocol,
with the context the game would send for that objective (objective text, hints, progress,
carrying). Each question uses a fresh session with no player_id, so nothing is remembered
or saved. Tool requests are answered "not available" because there is no game here.
"""
from __future__ import annotations

import re
import sys
import time
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
AI_SERVER = ROOT / "ai-server"
MISSIONS_TS = ROOT / "src/game/i18n/locales/en/missions.ts"
sys.path.insert(0, str(AI_SERVER))

_STR = r"""(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')"""


def _mission_strings() -> dict[str, str]:
    text = MISSIONS_TS.read_text(encoding="utf-8")
    out = {}
    for m in re.finditer(r"^\s*'(mission\.obj\.[^']+)':\s*" + _STR, text, re.M):
        out[m.group(1)] = (m.group(2) if m.group(2) is not None else m.group(3)).replace("\\'", "'").replace('\\"', '"')
    return out


class CloudHub:
    def __init__(self) -> None:
        from fastapi.testclient import TestClient  # noqa: PLC0415
        from app.main import app  # noqa: PLC0415
        from app.protocol import PROTOCOL_VERSION  # noqa: PLC0415

        self.client = TestClient(app)
        self.version = PROTOCOL_VERSION
        self.strings = _mission_strings()

    def context(self, group: str, task: str, state: dict | None) -> dict:
        s = self.strings
        ctx: dict = {}
        if f"mission.obj.{group}.text" in s:
            ctx["objective_id"] = group
            ctx["objective"] = s[f"mission.obj.{group}.text"]
            hints = []
            i = 0
            while f"mission.obj.{group}.hint.{i}" in s:
                hints.append(s[f"mission.obj.{group}.hint.{i}"])
                i += 1
            ctx["hints"] = hints
        else:
            ctx["objective"] = task
        if state:
            ctx["progress"] = list(state["progress"])
            ctx["player"] = {
                "day": 1, "night": False, "action": "idle",
                "carrying": {"kind": "Materials", "amount": state["carrying"]} if state["carrying"] else None,
            }
        return ctx

    def ask(self, question: str, context: dict, timeout: float = 60) -> tuple[str, float, int | None]:
        text, rung = "", None
        t = time.perf_counter()
        with self.client.websocket_connect("/ws") as ws:
            ws.send_json({"type": "hello", "session_id": f"compare-{uuid.uuid4().hex[:12]}",
                          "locale": "en", "protocol_version": self.version})
            ws.send_json({"type": "user_message", "text": question, "context": context})
            while time.perf_counter() - t < timeout:
                msg = ws.receive_json()
                kind = msg.get("type")
                if kind == "assistant_delta":
                    text += msg.get("text", "")
                elif kind == "assistant_reset":
                    text = ""
                elif kind == "tool_request":
                    ws.send_json({"type": "tool_result", "id": msg["id"], "ok": False,
                                  "error": "not available in this comparison (no game running)"})
                elif kind == "assistant_done":
                    rung = msg.get("help_rung")
                    break
                elif kind == "error":
                    return f"[error {msg.get('code')}: {msg.get('message')}]", time.perf_counter() - t, None
        return text.strip(), time.perf_counter() - t, rung
