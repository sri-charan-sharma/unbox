"""Security utilities for OAuth state CSRF protection and server-side sessions."""

from dataclasses import dataclass, field
import secrets
import time

from app.core.database import SQLiteDatabase, db as default_db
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
    """SQLite-backed server-side session store."""

    def __init__(
        self, ttl_seconds: int = 86400, database: SQLiteDatabase | None = None
    ) -> None:
        self._ttl_seconds = ttl_seconds
        self._db = database or default_db

    def create_session(self, user: GitHubUserProfile, github_access_token: str) -> str:
        self._purge_expired()
        session_id = secrets.token_urlsafe(32)
        expires_at = time.time() + self._ttl_seconds
        self._db.execute(
            """
            INSERT INTO sessions (session_id, user_json, github_access_token, expires_at)
            VALUES (?, ?, ?, ?)
            """,
            (session_id, user.model_dump_json(), github_access_token, expires_at),
        )
        return session_id

    def get_session(self, session_id: str | None) -> SessionData | None:
        if not session_id:
            return None
        row = self._db.fetch_one(
            "SELECT user_json, github_access_token, expires_at FROM sessions WHERE session_id = ?",
            (session_id,),
        )
        if row is None:
            return None
        if float(row["expires_at"]) < time.time():
            self.delete_session(session_id)
            return None
        return SessionData(
            user=GitHubUserProfile.model_validate_json(row["user_json"]),
            github_access_token=row["github_access_token"],
            expires_at=float(row["expires_at"]),
        )

    def delete_session(self, session_id: str | None) -> None:
        if session_id:
            self._db.execute("DELETE FROM sessions WHERE session_id = ?", (session_id,))

    def _purge_expired(self) -> None:
        self._db.execute("DELETE FROM sessions WHERE expires_at < ?", (time.time(),))
