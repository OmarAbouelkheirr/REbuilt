"""Conversation state, kept per session_id (not per socket) so a reconnect keeps the chat."""

from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any

from app.agent.memory import LearnerMemory
from app.protocol import LearnerProfile

MAX_HISTORY_MESSAGES = 40
MAX_SESSIONS = 500


@dataclass
class Session:
    id: str
    locale: str = "en"
    profile: LearnerProfile | None = None
    player_id: str | None = None
    memory: LearnerMemory | None = None
    needs_summary: bool = False
    history: list[dict[str, Any]] = field(default_factory=list)
    # Normalised lines from get_player_code results; the guard lets the model quote these.
    player_code: set[str] = field(default_factory=set)
    # Highest help rung already given per objective (see hint_ladder). Reset with the session.
    help_rungs: dict[str, int] = field(default_factory=dict)
    help_requests: dict[str, int] = field(default_factory=dict)

    def trim(self, limit: int = MAX_HISTORY_MESSAGES) -> None:
        """Keep the newest messages, cutting only at a user turn so tool calls stay paired."""
        if len(self.history) <= limit:
            return
        for i in range(len(self.history) - limit, len(self.history)):
            if self.history[i]["role"] == "user":
                del self.history[:i]
                return


class SessionStore:
    """In memory, least recently used dropped first. Cross-session summaries live in MemoryStore (AI-4)."""

    def __init__(self, max_sessions: int = MAX_SESSIONS) -> None:
        self._sessions: OrderedDict[str, Session] = OrderedDict()
        self._max = max_sessions

    def get(
        self,
        session_id: str,
        locale: str,
        profile: LearnerProfile | None = None,
        player_id: str | None = None,
        memory: LearnerMemory | None = None,
    ) -> Session:
        session = self._sessions.pop(session_id, None) or Session(id=session_id)
        session.locale = locale
        if profile is not None:
            session.profile = profile
        if player_id is not None:
            session.player_id = player_id
            session.memory = memory
        elif memory is not None:
            session.memory = memory
        self._sessions[session_id] = session
        while len(self._sessions) > self._max:
            self._sessions.popitem(last=False)
        return session

    def __contains__(self, session_id: str) -> bool:
        return session_id in self._sessions
