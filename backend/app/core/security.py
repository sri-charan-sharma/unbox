"""Security utilities for OAuth state CSRF protection and server-side sessions."""

from dataclasses import dataclass, field
import secrets
import time

from app.models.auth import GitHubUserProfile


@dataclass
class OAuthStateEntry:
    expires_at: float


@dataclass
class SessionData:
    user: GitHubUserProfile
    github_access_token: str = field(repr=False)
    expires_at: float


class OAuthStateStore:
    """In-memory, single-use OAuth state store with expiration."""

    def __init__(self, ttl_seconds: int = 600) -> None:
        self._ttl_seconds = ttl_seconds
        self._states: dict[str, OAuthStateEntry] = {}

    def create_state(self) -> str:
        self._purge_expired()
        state = secrets.token_urlsafe(32)
        self._states[state] = OAuthStateEntry(expires_at=time.time() + self._ttl_seconds)
        return state

    def consume_state(self, returned_state: str | None, cookie_state: str | None) -> bool:
        """Validate and consume an OAuth state token in constant time."""
        self._purge_expired()
        if not returned_state or not cookie_state:
            return False
        if not secrets.compare_digest(returned_state, cookie_state):
            return False

        entry = self._states.pop(returned_state, None)
        if entry is None:
            return False
        return entry.expires_at >= time.time()

    def _purge_expired(self) -> None:
        now = time.time()
        expired = [key for key, entry in self._states.items() if entry.expires_at < now]
        for key in expired:
            del self._states[key]


class SessionStore:
    """In-memory server-side session store."""

    def __init__(self, ttl_seconds: int = 86400) -> None:
        self._ttl_seconds = ttl_seconds
        self._sessions: dict[str, SessionData] = {}

    def create_session(self, user: GitHubUserProfile, github_access_token: str) -> str:
        self._purge_expired()
        session_id = secrets.token_urlsafe(32)
        self._sessions[session_id] = SessionData(
            user=user,
            github_access_token=github_access_token,
            expires_at=time.time() + self._ttl_seconds,
        )
        return session_id

    def get_session(self, session_id: str | None) -> SessionData | None:
        if not session_id:
            return None
        session = self._sessions.get(session_id)
        if session is None:
            return None
        if session.expires_at < time.time():
            self._sessions.pop(session_id, None)
            return None
        return session

    def delete_session(self, session_id: str | None) -> None:
        if session_id:
            self._sessions.pop(session_id, None)

    def _purge_expired(self) -> None:
        now = time.time()
        expired = [sid for sid, data in self._sessions.items() if data.expires_at < now]
        for sid in expired:
            del self._sessions[sid]
