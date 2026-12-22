"""User-isolated SQLite store for ingested repository contexts and learning progress."""

from datetime import datetime, timezone
import uuid

from app.core.database import SQLiteDatabase, db as default_db
from app.models.ingestion import RepoIngestResponse
from app.models.learning import (
    DifficultyLevel,
    LearningPathResponse,
    SavedLearningPathSummary,
)


class RepoContextStore:
    """Stores ingested repository data and learning progress isolated by user ID."""

    def __init__(self, database: SQLiteDatabase | None = None) -> None:
        self._db = database or default_db

    @staticmethod
    def build_repository_id(owner: str, name: str, branch: str) -> str:
        return f"{owner}/{name}@{branch}"

    def save_repository(self, user_id: int, repo_data: RepoIngestResponse) -> str:
        repo_id = self.build_repository_id(
            repo_data.owner, repo_data.name, repo_data.branch
        )
        now = datetime.now(timezone.utc).isoformat()
        self._db.execute(
            """
            INSERT INTO ingested_repos (user_id, repository_id, payload_json, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(user_id, repository_id) DO UPDATE SET
                payload_json = excluded.payload_json,
                updated_at = excluded.updated_at
            """,
            (user_id, repo_id, repo_data.model_dump_json(), now),
        )
        return repo_id

    def get_repository(
        self, user_id: int, repository_id: str
    ) -> RepoIngestResponse | None:
        row = self._db.fetch_one(
            "SELECT payload_json FROM ingested_repos WHERE user_id = ? AND repository_id = ?",
            (user_id, repository_id),
        )
        if row is None:
            return None
        return RepoIngestResponse.model_validate_json(row["payload_json"])

    def list_user_repositories(self, user_id: int) -> list[RepoIngestResponse]:
        rows = self._db.fetch_all(
            "SELECT payload_json FROM ingested_repos WHERE user_id = ? ORDER BY updated_at DESC",
            (user_id,),
        )
        return [RepoIngestResponse.model_validate_json(r["payload_json"]) for r in rows]

    def save_learning_path(
        self,
        user_id: int,
        repository_id: str,
        difficulty: DifficultyLevel,
        learning_path: LearningPathResponse,
        reset_progress: bool = False,
    ) -> None:
        self._db.execute(
            """
            INSERT INTO active_learning_paths (user_id, repository_id, difficulty, payload_json)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(user_id, repository_id, difficulty) DO UPDATE SET
                payload_json = excluded.payload_json
            """,
            (user_id, repository_id, difficulty, learning_path.model_dump_json()),
        )
        if reset_progress:
            self._db.execute(
                """
                DELETE FROM completed_lessons
                WHERE user_id = ? AND repository_id = ? AND difficulty = ?
                """,
                (user_id, repository_id, difficulty),
            )

    def get_learning_path(
        self,
        user_id: int,
        repository_id: str,
        difficulty: DifficultyLevel,
    ) -> LearningPathResponse | None:
        row = self._db.fetch_one(
            """
            SELECT payload_json FROM active_learning_paths
            WHERE user_id = ? AND repository_id = ? AND difficulty = ?
            """,
            (user_id, repository_id, difficulty),
        )
        if row is None:
            return None
        return LearningPathResponse.model_validate_json(row["payload_json"])

    def get_completed_lessons(
        self,
        user_id: int,
        repository_id: str,
        difficulty: DifficultyLevel,
    ) -> set[str]:
        rows = self._db.fetch_all(
            """
            SELECT lesson_id FROM completed_lessons
            WHERE user_id = ? AND repository_id = ? AND difficulty = ?
            """,
            (user_id, repository_id, difficulty),
        )
        return {row["lesson_id"] for row in rows}

    def mark_lesson_completed(
        self,
        user_id: int,
        repository_id: str,
        difficulty: DifficultyLevel,
        lesson_id: str,
    ) -> set[str]:
        self._db.execute(
            """
            INSERT OR IGNORE INTO completed_lessons (user_id, repository_id, difficulty, lesson_id)
            VALUES (?, ?, ?, ?)
            """,
            (user_id, repository_id, difficulty, lesson_id),
        )
        return self.get_completed_lessons(user_id, repository_id, difficulty)

    def archive_learning_path(
        self,
        user_id: int,
        repository_id: str,
        difficulty: DifficultyLevel,
        title: str | None = None,
    ) -> SavedLearningPathSummary | None:
        active = self.get_learning_path(user_id, repository_id, difficulty)
        if active is None:
            return None

        completed = self.get_completed_lessons(user_id, repository_id, difficulty)
        snapshot = active.model_copy(deep=True)
        snapshot.completed_lesson_ids = sorted(completed)

        saved_id = uuid.uuid4().hex[:12]
        lesson_count = sum(len(m.lessons) for m in snapshot.modules)
        clean_title = (title or "").strip() or (
            f"{snapshot.repository} ({difficulty.capitalize()})"
        )
        saved_at = datetime.now(timezone.utc).isoformat()
        summary = SavedLearningPathSummary(
            id=saved_id,
            title=clean_title,
            repository_id=repository_id,
            repository=snapshot.repository,
            difficulty=difficulty,
            saved_at=saved_at,
            module_count=len(snapshot.modules),
            lesson_count=lesson_count,
            completed_count=len(completed),
        )
        self._db.execute(
            """
            INSERT INTO saved_learning_paths (user_id, saved_id, repository_id, summary_json, payload_json, saved_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                saved_id,
                repository_id,
                summary.model_dump_json(),
                snapshot.model_dump_json(),
                saved_at,
            ),
        )
        return summary

    def list_saved_paths(
        self, user_id: int, repository_id: str | None = None
    ) -> list[SavedLearningPathSummary]:
        if repository_id is None:
            rows = self._db.fetch_all(
                "SELECT summary_json FROM saved_learning_paths WHERE user_id = ? ORDER BY saved_at DESC",
                (user_id,),
            )
        else:
            rows = self._db.fetch_all(
                """
                SELECT summary_json FROM saved_learning_paths
                WHERE user_id = ? AND repository_id = ?
                ORDER BY saved_at DESC
                """,
                (user_id, repository_id),
            )
        return [SavedLearningPathSummary.model_validate_json(r["summary_json"]) for r in rows]

    def load_saved_path(
        self, user_id: int, saved_id: str
    ) -> LearningPathResponse | None:
        row = self._db.fetch_one(
            """
            SELECT summary_json, payload_json FROM saved_learning_paths
            WHERE user_id = ? AND saved_id = ?
            """,
            (user_id, saved_id),
        )
        if row is None:
            return None
        summary = SavedLearningPathSummary.model_validate_json(row["summary_json"])
        restored = LearningPathResponse.model_validate_json(row["payload_json"])
        self.save_learning_path(
            user_id,
            summary.repository_id,
            summary.difficulty,
            restored,
            reset_progress=True,
        )
        for lid in restored.completed_lesson_ids:
            self.mark_lesson_completed(
                user_id, summary.repository_id, summary.difficulty, lid
            )
        return restored

    def delete_saved_path(self, user_id: int, saved_id: str) -> bool:
        existing = self._db.fetch_one(
            "SELECT 1 FROM saved_learning_paths WHERE user_id = ? AND saved_id = ?",
            (user_id, saved_id),
        )
        if existing is None:
            return False
        self._db.execute(
            "DELETE FROM saved_learning_paths WHERE user_id = ? AND saved_id = ?",
            (user_id, saved_id),
        )
        return True

    def delete_user_repositories(self, user_id: int) -> None:
        self._db.execute("DELETE FROM ingested_repos WHERE user_id = ?", (user_id,))
        self._db.execute(
            "DELETE FROM active_learning_paths WHERE user_id = ?", (user_id,)
        )
        self._db.execute("DELETE FROM completed_lessons WHERE user_id = ?", (user_id,))
        self._db.execute(
            "DELETE FROM saved_learning_paths WHERE user_id = ?", (user_id,)
        )


repo_context_store = RepoContextStore()
