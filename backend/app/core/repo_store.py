"""User-isolated in-memory store for ingested repository contexts and learning progress."""

from datetime import datetime, timezone
import uuid

from app.models.ingestion import RepoIngestResponse
from app.models.learning import (
    DifficultyLevel,
    LearningPathResponse,
    SavedLearningPathSummary,
)


class RepoContextStore:
    """Stores ingested repository data and learning progress isolated by user ID."""

    def __init__(self) -> None:
        self._repos: dict[tuple[int, str], RepoIngestResponse] = {}
        self._learning_paths: dict[
            tuple[int, str, DifficultyLevel], LearningPathResponse
        ] = {}
        self._completed_lessons: dict[
            tuple[int, str, DifficultyLevel], set[str]
        ] = {}
        self._saved_paths: dict[
            tuple[int, str], tuple[SavedLearningPathSummary, LearningPathResponse]
        ] = {}

    @staticmethod
    def build_repository_id(owner: str, name: str, branch: str) -> str:
        return f"{owner}/{name}@{branch}"

    def save_repository(self, user_id: int, repo_data: RepoIngestResponse) -> str:
        repo_id = self.build_repository_id(
            repo_data.owner, repo_data.name, repo_data.branch
        )
        self._repos[(user_id, repo_id)] = repo_data
        return repo_id

    def get_repository(
        self, user_id: int, repository_id: str
    ) -> RepoIngestResponse | None:
        return self._repos.get((user_id, repository_id))

    def save_learning_path(
        self,
        user_id: int,
        repository_id: str,
        difficulty: DifficultyLevel,
        learning_path: LearningPathResponse,
        reset_progress: bool = False,
    ) -> None:
        self._learning_paths[(user_id, repository_id, difficulty)] = learning_path
        if reset_progress:
            self._completed_lessons[(user_id, repository_id, difficulty)] = set()
        else:
            self._completed_lessons.setdefault(
                (user_id, repository_id, difficulty), set()
            )

    def get_learning_path(
        self,
        user_id: int,
        repository_id: str,
        difficulty: DifficultyLevel,
    ) -> LearningPathResponse | None:
        return self._learning_paths.get((user_id, repository_id, difficulty))

    def get_completed_lessons(
        self,
        user_id: int,
        repository_id: str,
        difficulty: DifficultyLevel,
    ) -> set[str]:
        return set(
            self._completed_lessons.get((user_id, repository_id, difficulty), set())
        )

    def mark_lesson_completed(
        self,
        user_id: int,
        repository_id: str,
        difficulty: DifficultyLevel,
        lesson_id: str,
    ) -> set[str]:
        completed = self._completed_lessons.setdefault(
            (user_id, repository_id, difficulty), set()
        )
        completed.add(lesson_id)
        return set(completed)

    def archive_learning_path(
        self,
        user_id: int,
        repository_id: str,
        difficulty: DifficultyLevel,
        title: str | None = None,
    ) -> SavedLearningPathSummary | None:
        active = self._learning_paths.get((user_id, repository_id, difficulty))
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
        summary = SavedLearningPathSummary(
            id=saved_id,
            title=clean_title,
            repository_id=repository_id,
            repository=snapshot.repository,
            difficulty=difficulty,
            saved_at=datetime.now(timezone.utc).isoformat(),
            module_count=len(snapshot.modules),
            lesson_count=lesson_count,
            completed_count=len(completed),
        )
        self._saved_paths[(user_id, saved_id)] = (summary, snapshot)
        return summary

    def list_saved_paths(
        self, user_id: int, repository_id: str | None = None
    ) -> list[SavedLearningPathSummary]:
        items = [
            summary
            for (uid, _), (summary, _) in self._saved_paths.items()
            if uid == user_id
            and (repository_id is None or summary.repository_id == repository_id)
        ]
        return sorted(items, key=lambda s: s.saved_at, reverse=True)

    def load_saved_path(
        self, user_id: int, saved_id: str
    ) -> LearningPathResponse | None:
        entry = self._saved_paths.get((user_id, saved_id))
        if entry is None:
            return None
        summary, snapshot = entry
        restored = snapshot.model_copy(deep=True)
        self._learning_paths[
            (user_id, summary.repository_id, summary.difficulty)
        ] = restored
        self._completed_lessons[
            (user_id, summary.repository_id, summary.difficulty)
        ] = set(restored.completed_lesson_ids)
        return restored

    def delete_saved_path(self, user_id: int, saved_id: str) -> bool:
        return self._saved_paths.pop((user_id, saved_id), None) is not None

    def delete_user_repositories(self, user_id: int) -> None:
        for k in [k for k in self._repos if k[0] == user_id]:
            del self._repos[k]
        for k in [k for k in self._learning_paths if k[0] == user_id]:
            del self._learning_paths[k]
        for k in [k for k in self._completed_lessons if k[0] == user_id]:
            del self._completed_lessons[k]
        for k in [k for k in self._saved_paths if k[0] == user_id]:
            del self._saved_paths[k]


repo_context_store = RepoContextStore()
