"""Repository ingestion and AI codebase understanding endpoints."""

from fastapi import APIRouter, HTTPException, Request, status

from app.api.auth import session_store
from app.core.config import settings
from app.core.repo_store import repo_context_store
from app.models.ai import RepoAskRequest, RepoAskResponse
from app.models.ingestion import RepoIngestRequest, RepoIngestResponse
from app.services.ai_understanding_service import (
    AIUnderstandingError,
    answer_repository_question,
)
from app.services.repo_ingestion_service import RepoIngestionError, ingest_repository

router = APIRouter(prefix="/api/repos", tags=["repos"])


@router.get("/ingested", response_model=list[RepoIngestResponse])
def list_ingested_repos(request: Request) -> list[RepoIngestResponse]:
    """Return previously ingested repositories for the authenticated user."""
    session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    session = session_store.get_session(session_id)
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to list ingested repositories.",
        )
    return repo_context_store.list_user_repositories(session.user.id)


@router.post("/ingest", response_model=RepoIngestResponse)
async def ingest_repo(
    payload: RepoIngestRequest,
    request: Request,
) -> RepoIngestResponse:
    """Download, safely extract, normalize, and analyze a selected GitHub repository."""
    session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    session = session_store.get_session(session_id)
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to ingest a repository.",
        )

    try:
        result = await ingest_repository(
            access_token=session.github_access_token,
            owner=payload.owner,
            name=payload.name,
            branch=payload.default_branch,
        )
    except RepoIngestionError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    repo_id = repo_context_store.save_repository(session.user.id, result)
    result.repository_id = repo_id
    return result


@router.post("/ask", response_model=RepoAskResponse)
async def ask_about_repo(
    payload: RepoAskRequest,
    request: Request,
) -> RepoAskResponse:
    """Answer an evidence-grounded question about an ingested repository."""
    session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    session = session_store.get_session(session_id)
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to query repository understanding.",
        )

    repo_data = repo_context_store.get_repository(session.user.id, payload.repository_id)
    if repo_data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ingested repository context not found for this user. Please ingest the repository first.",
        )

    try:
        return await answer_repository_question(
            repository_id=payload.repository_id,
            repo_data=repo_data,
            question=payload.question,
            focus_files=payload.focus_files,
            history=payload.history,
        )
    except AIUnderstandingError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
