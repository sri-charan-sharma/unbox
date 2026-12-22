"""Learning path generation, persistence, and knowledge-check endpoints."""

from fastapi import APIRouter, HTTPException, Query, Request, status

from app.api.auth import session_store
from app.core.config import settings
from app.core.repo_store import repo_context_store
from app.models.learning import (
    KnowledgeCheckSubmitRequest,
    KnowledgeCheckSubmitResponse,
    LearningPathGenerateRequest,
    LearningPathResponse,
    SavedLearningPathSummary,
    SaveLearningPathRequest,
)
from app.services.ai_understanding_service import AIUnderstandingError
from app.services.learning_path_service import (
    compute_unlocked_lesson_ids,
    evaluate_knowledge_check,
    generate_learning_path,
)

router = APIRouter(prefix="/api/learning", tags=["learning"])


def _require_user_id(request: Request) -> int:
    session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    session = session_store.get_session(session_id)
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required for learning path operations.",
        )
    return session.user.id


@router.post("/generate", response_model=LearningPathResponse)
async def generate_path(
    payload: LearningPathGenerateRequest,
    request: Request,
) -> LearningPathResponse:
    """Generate a new (or retrieve cached) difficulty-adapted learning path."""
    user_id = _require_user_id(request)

    repo_data = repo_context_store.get_repository(user_id, payload.repository_id)
    if repo_data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ingested repository context not found. Please ingest the repository first.",
        )

    if not payload.force_regenerate:
        completed = repo_context_store.get_completed_lessons(
            user_id, payload.repository_id, payload.difficulty
        )
        existing = repo_context_store.get_learning_path(
            user_id, payload.repository_id, payload.difficulty
        )
        if existing is not None:
            existing.completed_lesson_ids = sorted(completed)
            existing.unlocked_lesson_ids = compute_unlocked_lesson_ids(
                existing.modules, completed
            )
            return existing

    try:
        learning_path = await generate_learning_path(
            repository_id=payload.repository_id,
            repo_data=repo_data,
            difficulty=payload.difficulty,
            completed_lesson_ids=set(),
        )
    except AIUnderstandingError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    repo_context_store.save_learning_path(
        user_id,
        payload.repository_id,
        payload.difficulty,
        learning_path,
        reset_progress=True,
    )
    return learning_path


@router.post("/save", response_model=SavedLearningPathSummary)
def save_path(
    payload: SaveLearningPathRequest,
    request: Request,
) -> SavedLearningPathSummary:
    """Save the user's current learning path so they can generate a new one anytime."""
    user_id = _require_user_id(request)
    summary = repo_context_store.archive_learning_path(
        user_id=user_id,
        repository_id=payload.repository_id,
        difficulty=payload.difficulty,
        title=payload.title,
    )
    if summary is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active learning path found to save. Generate one first.",
        )
    return summary


@router.get("/saved", response_model=list[SavedLearningPathSummary])
def list_saved_paths(
    request: Request,
    repository_id: str | None = Query(default=None),
) -> list[SavedLearningPathSummary]:
    """List saved learning paths for the authenticated user."""
    user_id = _require_user_id(request)
    return repo_context_store.list_saved_paths(
        user_id=user_id, repository_id=repository_id
    )


@router.post("/saved/{saved_id}/load", response_model=LearningPathResponse)
def load_saved_path(saved_id: str, request: Request) -> LearningPathResponse:
    """Restore a previously saved learning path as the active path."""
    user_id = _require_user_id(request)
    restored = repo_context_store.load_saved_path(user_id=user_id, saved_id=saved_id)
    if restored is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Saved learning path not found.",
        )
    return restored


@router.delete("/saved/{saved_id}")
def delete_saved_path(saved_id: str, request: Request) -> dict[str, bool]:
    """Delete a saved learning path."""
    user_id = _require_user_id(request)
    deleted = repo_context_store.delete_saved_path(user_id=user_id, saved_id=saved_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Saved learning path not found.",
        )
    return {"deleted": True}


@router.post("/check", response_model=KnowledgeCheckSubmitResponse)
def submit_knowledge_check(
    payload: KnowledgeCheckSubmitRequest,
    request: Request,
) -> KnowledgeCheckSubmitResponse:
    """Evaluate a lesson knowledge check and unlock the next lesson on pass."""
    user_id = _require_user_id(request)

    learning_path = repo_context_store.get_learning_path(
        user_id, payload.repository_id, payload.difficulty
    )
    if learning_path is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Learning path not found. Generate the learning path first.",
        )

    completed = repo_context_store.get_completed_lessons(
        user_id, payload.repository_id, payload.difficulty
    )
    result = evaluate_knowledge_check(
        learning_path=learning_path,
        lesson_id=payload.lesson_id,
        answers=payload.answers,
        completed_lesson_ids=completed,
    )
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Lesson not found in this learning path.",
        )

    if result.passed:
        repo_context_store.mark_lesson_completed(
            user_id, payload.repository_id, payload.difficulty, payload.lesson_id
        )

    return result
