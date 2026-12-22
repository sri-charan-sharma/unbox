"""Interview Prep endpoints for open-ended codebase walkthroughs and AI critique."""

from fastapi import APIRouter, HTTPException, Request, status

from app.api.auth import session_store
from app.core.config import settings
from app.core.repo_store import repo_context_store
from app.models.interview import (
    InterviewEvaluateRequest,
    InterviewEvaluateResponse,
    InterviewGenerateRequest,
    InterviewGenerateResponse,
)
from app.services.ai_understanding_service import AIUnderstandingError
from app.services.interview_service import (
    evaluate_interview_answer,
    generate_interview_questions,
)

router = APIRouter(prefix="/api/interview", tags=["interview"])


def _require_user_id(request: Request) -> int:
    session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    session = session_store.get_session(session_id)
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required for interview prep.",
        )
    return session.user.id


@router.post("/generate", response_model=InterviewGenerateResponse)
async def generate_questions(
    payload: InterviewGenerateRequest,
    request: Request,
) -> InterviewGenerateResponse:
    """Generate project-specific open-ended interview questions."""
    user_id = _require_user_id(request)
    repo_data = repo_context_store.get_repository(user_id, payload.repository_id)
    if repo_data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ingested repository context not found. Please ingest the repository first.",
        )

    try:
        return await generate_interview_questions(
            repository_id=payload.repository_id,
            repo_data=repo_data,
            difficulty=payload.difficulty,
        )
    except AIUnderstandingError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@router.post("/evaluate", response_model=InterviewEvaluateResponse)
async def evaluate_answer(
    payload: InterviewEvaluateRequest,
    request: Request,
) -> InterviewEvaluateResponse:
    """Grade the user's open-ended interview explanation against actual repository code."""
    user_id = _require_user_id(request)
    repo_data = repo_context_store.get_repository(user_id, payload.repository_id)
    if repo_data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ingested repository context not found. Please ingest the repository first.",
        )

    try:
        return await evaluate_interview_answer(repo_data=repo_data, payload=payload)
    except AIUnderstandingError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
