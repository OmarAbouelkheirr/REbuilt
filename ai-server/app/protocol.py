"""WebSocket message models. The contract is in README.md (section "العقد المشترك").

Changing a message here is a contract change: update the game side (src/game/assistant/)
in the same phase.
"""

from typing import Annotated, Any, Literal, Union

from pydantic import BaseModel, ConfigDict, Field

PROTOCOL_VERSION = 1


class _Msg(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---- game -> server -------------------------------------------------------

AgeBand = Literal["under_10", "10_13", "14_17", "18_plus"]
Experience = Literal["first_time", "blocks", "knows_language", "programmer"]


class LearnerProfile(_Msg):
    """Optional player onboarding answers (AI-2). Any field may be skipped."""

    name: str | None = Field(default=None, max_length=64)
    age_band: AgeBand | None = None
    experience: Experience | None = None


class Hello(_Msg):
    type: Literal["hello"]
    session_id: str = Field(min_length=1, max_length=128)
    locale: Literal["ar", "en"]
    protocol_version: int
    profile: LearnerProfile | None = None
    player_id: str | None = Field(default=None, min_length=1, max_length=128)


class TurnContext(_Msg):
    """Small snapshot the game sends with each message, so the model rarely needs a tool call
    for the basics. Bigger data (full code, world, library pages) stays behind tools."""

    objective: str | None = None
    hints: list[str] = Field(default_factory=list)
    has_more_hints: bool = False
    diagnostics: list[dict[str, Any]] = Field(default_factory=list)
    in_code_lesson: bool = False
    open_editor: str | None = None


class UserMessage(_Msg):
    type: Literal["user_message"]
    text: str = Field(min_length=1, max_length=2000)
    intent: Literal["what_now", "explain_more", "explain_concept"] | None = None
    context: TurnContext | None = None


class ToolResult(_Msg):
    type: Literal["tool_result"]
    id: str
    ok: bool
    result: Any | None = None
    error: str | None = None


class Cancel(_Msg):
    type: Literal["cancel"]


class ForgetMe(_Msg):
    """Erase the player's stored learner memory (AI-4)."""

    type: Literal["forget_me"]


ClientMessage = Annotated[
    Union[Hello, UserMessage, ToolResult, Cancel, ForgetMe],
    Field(discriminator="type"),
]


# ---- server -> game -------------------------------------------------------

class AssistantDelta(_Msg):
    type: Literal["assistant_delta"] = "assistant_delta"
    text: str


class ToolRequest(_Msg):
    type: Literal["tool_request"] = "tool_request"
    id: str
    name: str
    args: dict[str, Any] = Field(default_factory=dict)


class AssistantReset(_Msg):
    """Discard the text of the current reply shown so far; a new version follows."""

    type: Literal["assistant_reset"] = "assistant_reset"


class AssistantDone(_Msg):
    type: Literal["assistant_done"] = "assistant_done"


class MemoryCleared(_Msg):
    """Confirms the player's stored learner memory was deleted (AI-4)."""

    type: Literal["memory_cleared"] = "memory_cleared"


class ErrorMessage(_Msg):
    type: Literal["error"] = "error"
    code: str
    message: str


ServerMessage = Union[AssistantDelta, ToolRequest, AssistantReset, AssistantDone, MemoryCleared, ErrorMessage]
