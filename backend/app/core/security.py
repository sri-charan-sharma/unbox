"""Security utilities for OAuth state CSRF protection and encrypted server-side sessions."""

import base64
from dataclasses import dataclass, field
import hashlib
import hmac
import os
import secrets
import time

from app.core.config import settings
from app.core.database import SQLiteDatabase, db as default_db
from app.models.auth import GitHubUserProfile

TOKEN_PREFIX = "enc:v1:"


def _derive_keys() -> tuple[bytes, bytes]:
    secret = (
        os.getenv("TOKEN_ENCRYPTION_KEY", "").strip() or settings.GITHUB_CLIENT_SECRET
    ).encode("utf-8")
    enc_key = hashlib.sha256(b"unbox:enc:" + secret).digest()
    mac_key = hashlib.sha256(b"unbox:mac:" + secret).digest()
    return enc_key, mac_key


def _xor_keystream(enc_key: bytes, nonce: bytes, data: bytes) -> bytes:
    output = bytearray(len(data))
    offset = 0
    counter = 0
    while offset < len(data):
        block = hashlib.sha256(enc_key + nonce + counter.to_bytes(4, "big")).digest()
        chunk_len = min(len(block), len(data) - offset)
        for i in range(chunk_len):
            output[offset + i] = data[offset + i] ^ block[i]
        offset += chunk_len
        counter += 1
    return bytes(output)


def encrypt_token(plain_token: str) -> str:
    """Encrypt a GitHub access token with authenticated encryption before SQLite storage."""
    enc_key, mac_key = _derive_keys()
    nonce = secrets.token_bytes(16)
    ciphertext = _xor_keystream(enc_key, nonce, plain_token.encode("utf-8"))
    tag = hmac.new(mac_key, nonce + ciphertext, hashlib.sha256).digest()
    blob = base64.urlsafe_b64encode(nonce + tag + ciphertext).decode("ascii")
    return f"{TOKEN_PREFIX}{blob}"


def decrypt_token(stored_value: str) -> str | None:
    """Decrypt a stored GitHub access token (supporting legacy plaintext rows)."""
    if not stored_value.startswith(TOKEN_PREFIX):
        return stored_value
    try:
        raw = base64.urlsafe_b64decode(stored_value[len(TOKEN_PREFIX) :].encode("ascii"))
    except ValueError:
        return None
    if len(raw) < 48:
        return None
    nonce = raw[:16]
    tag = raw[16:48]
    ciphertext = raw[48:]
    enc_key, mac_key = _derive_keys()
    expected_tag = hmac.new(mac_key, nonce + ciphertext, hashlib.sha256).digest()
    if not hmac.compare_digest(tag, expected_tag):
        return None
    return _xor_keystream(enc_key, nonce, ciphertext).decode("utf-8")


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
    """SQLite-backed server-side session store with encrypted tokens."""

    def __init__(
        self, ttl_seconds: int = 86400, database: SQLiteDatabase | None = None
    ) -> None:
        self._ttl_seconds = ttl_seconds
        self._db = database or default_db

    def create_session(self, user: GitHubUserProfile, github_access_token: str) -> str:
        self._purge_expired()
        session_id = secrets.token_urlsafe(32)
        expires_at = time.time() + self._ttl_seconds
        encrypted_token = encrypt_token(github_access_token)
        self._db.execute(
            """
            INSERT INTO sessions (session_id, user_json, github_access_token, expires_at)
            VALUES (?, ?, ?, ?)
            """,
            (session_id, user.model_dump_json(), encrypted_token, expires_at),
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
        token = decrypt_token(row["github_access_token"])
        if token is None:
            self.delete_session(session_id)
            return None
        return SessionData(
            user=GitHubUserProfile.model_validate_json(row["user_json"]),
            github_access_token=token,
            expires_at=float(row["expires_at"]),
        )

    def delete_session(self, session_id: str | None) -> None:
        if session_id:
            self._db.execute("DELETE FROM sessions WHERE session_id = ?", (session_id,))

    def _purge_expired(self) -> None:
        self._db.execute("DELETE FROM sessions WHERE expires_at < ?", (time.time(),))
