"""Zero-setup SQLite persistence for UNBOX sessions, ingested repos, and learning paths."""

from contextlib import closing
from pathlib import Path
import sqlite3
import threading

from app.core.config import BACKEND_DIR

DEFAULT_DB_PATH = BACKEND_DIR / "unbox.db"


class SQLiteDatabase:
    """Thread-safe SQLite connection helper with schema initialization."""

    def __init__(self, db_path: Path | None = None) -> None:
        self.db_path = db_path or DEFAULT_DB_PATH
        self._lock = threading.Lock()
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._lock, closing(self._connect()) as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    session_id TEXT PRIMARY KEY,
                    user_json TEXT NOT NULL,
                    github_access_token TEXT NOT NULL,
                    expires_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS ingested_repos (
                    user_id INTEGER NOT NULL,
                    repository_id TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (user_id, repository_id)
                );

                CREATE TABLE IF NOT EXISTS active_learning_paths (
                    user_id INTEGER NOT NULL,
                    repository_id TEXT NOT NULL,
                    difficulty TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    PRIMARY KEY (user_id, repository_id, difficulty)
                );

                CREATE TABLE IF NOT EXISTS completed_lessons (
                    user_id INTEGER NOT NULL,
                    repository_id TEXT NOT NULL,
                    difficulty TEXT NOT NULL,
                    lesson_id TEXT NOT NULL,
                    PRIMARY KEY (user_id, repository_id, difficulty, lesson_id)
                );

                CREATE TABLE IF NOT EXISTS saved_learning_paths (
                    user_id INTEGER NOT NULL,
                    saved_id TEXT PRIMARY KEY,
                    repository_id TEXT NOT NULL,
                    summary_json TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    saved_at TEXT NOT NULL
                );
                """
            )
            conn.commit()

    def execute(self, query: str, params: tuple = ()) -> None:
        with self._lock, closing(self._connect()) as conn:
            conn.execute(query, params)
            conn.commit()

    def fetch_one(self, query: str, params: tuple = ()) -> sqlite3.Row | None:
        with self._lock, closing(self._connect()) as conn:
            return conn.execute(query, params).fetchone()

    def fetch_all(self, query: str, params: tuple = ()) -> list[sqlite3.Row]:
        with self._lock, closing(self._connect()) as conn:
            return conn.execute(query, params).fetchall()


db = SQLiteDatabase()
