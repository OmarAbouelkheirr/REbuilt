import pytest
from pydantic import TypeAdapter, ValidationError

from app.protocol import ClientMessage

client = TypeAdapter(ClientMessage)


def test_hello_parses():
    msg = client.validate_python(
        {"type": "hello", "session_id": "s1", "locale": "ar", "protocol_version": 1}
    )
    assert msg.type == "hello"


def test_user_message_with_intent():
    msg = client.validate_python({"type": "user_message", "text": "أعمل إيه؟", "intent": "what_now"})
    assert msg.intent == "what_now"


def test_user_message_with_context():
    msg = client.validate_python(
        {
            "type": "user_message",
            "text": "what now?",
            "context": {"objective": "Make Cart-1 count", "hints": ["Press Run"], "in_code_lesson": True},
        }
    )
    assert msg.context.in_code_lesson is True
    assert msg.context.has_more_hints is False


def test_unknown_type_rejected():
    with pytest.raises(ValidationError):
        client.validate_python({"type": "run_code"})


def test_extra_field_rejected():
    with pytest.raises(ValidationError):
        client.validate_python({"type": "cancel", "unexpected": True})


def test_empty_user_message_rejected():
    with pytest.raises(ValidationError):
        client.validate_python({"type": "user_message", "text": ""})


def test_hello_with_player_id_parses():
    msg = client.validate_python(
        {
            "type": "hello",
            "session_id": "s1",
            "locale": "ar",
            "protocol_version": 1,
            "player_id": "player-uuid-123",
        }
    )
    assert msg.player_id == "player-uuid-123"


def test_forget_me_parses():
    msg = client.validate_python({"type": "forget_me"})
    assert msg.type == "forget_me"
