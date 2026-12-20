from fastapi.testclient import TestClient

from app.agent.settler_line import validate_settler_line
from app.config import Settings
from app.llm.fake import ScriptedProvider
from app.llm.provider import TextChunk
from app.main import create_app
from app.protocol import TurnContext


def test_validate_settler_line_checks_terms_length_and_code():
    ok, reason = validate_settler_line(
        "يا هندسة! الكشاف طافي بالليل والورشة ضلمة.",
        ["كشاف", "الكشاف"],
        ["ليل", "الليل"],
    )
    assert ok is True
    assert reason == "ok"

    ok, reason = validate_settler_line(
        "يا هندسة! الورشة ضلمة النهارده.",
        ["كشاف", "الكشاف"],
        ["ليل", "الليل"],
    )
    assert ok is False
    assert reason == "missing_building_term"

    ok, reason = validate_settler_line(
        "يا هندسة! الكشاف مش مظبوط.",
        ["كشاف", "الكشاف"],
        ["ليل", "الليل"],
    )
    assert ok is False
    assert reason == "missing_sensor_term"

    ok, reason = validate_settler_line(
        "The lamp is broken. It fails at night. Fix it now.",
        ["lamp"],
        ["night"],
    )
    assert ok is False
    assert reason == "too_many_sentences"

    ok, reason = validate_settler_line(
        "Lamp at night ```turn on```",
        ["lamp"],
        ["night"],
    )
    assert ok is False
    assert reason == "contains_code"


def test_settler_line_endpoint_accepts_valid_llm_and_rejects_missing_terms():
    valid_provider = ScriptedProvider(
        [[TextChunk("يا هندسة! الكشاف بيولّع الضهر ويسيبنا بالليل في الضلمة.")]]
    )
    client = TestClient(create_app(Settings(model="test", memory_db_path=":memory:"), valid_provider))
    res = client.post(
        "/api/settler-line",
        json={
            "template_id": "lamp-night",
            "speaker": "teo",
            "age_band": "under_10",
            "locale": "ar",
            "building_name": "الكشاف",
            "sensor_name": "الليل",
            "building_terms": ["كشاف", "الكشاف"],
            "sensor_terms": ["ليل", "الليل"],
            "problem_hint": "lamp on by day, off at night",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["valid"] is True
    assert body["source"] == "llm"
    assert "الكشاف" in body["text"]

    bad_provider = ScriptedProvider([[TextChunk("مشكلة كبيرة يا بطل، شوفها بسرعة!")]])
    bad_client = TestClient(create_app(Settings(model="test", memory_db_path=":memory:"), bad_provider))
    res2 = bad_client.post(
        "/api/settler-line",
        json={
            "template_id": "lamp-night",
            "speaker": "teo",
            "locale": "ar",
            "building_name": "الكشاف",
            "sensor_name": "الليل",
            "building_terms": ["كشاف", "الكشاف"],
            "sensor_terms": ["ليل", "الليل"],
        },
    )
    assert res2.status_code == 200
    body2 = res2.json()
    assert body2["valid"] is False
    assert body2["source"] == "rejected"
    assert body2["text"] == ""
    assert body2["reason"] == "missing_building_term"


def test_turn_context_accepts_active_work_order():
    ctx = TurnContext(
        objective="Program the floodlight",
        in_code_lesson=True,
        open_editor="building:Lamp-1",
        active_work_order={
            "id": "lamp-night",
            "goal": "ON at night · OFF by day",
            "failed_fixtures": ["day-on", "night-off"],
            "current_code": "turn on",
        },
    )
    assert ctx.active_work_order is not None
    assert ctx.active_work_order.id == "lamp-night"
    assert ctx.active_work_order.failed_fixtures == ["day-on", "night-off"]
