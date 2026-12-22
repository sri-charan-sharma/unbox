"""GitHub repository discovery endpoints."""

from fastapi import APIRouter, HTTPException, Query, Request, status

from app.api.auth import session_store
from app.core.config import settings
from app.models.github import RepositoryListResponse
from app.services.github_repo_service import GitHubRepoError, fetch_user_repositories

router = APIRouter(prefix="/api/github", tags=["github"])


@router.get("/repos", response_model=RepositoryListResponse)
async def list_repositories(
    request: Request,
    page: int = Query(1, ge=1, description="Page number (1-indexed)."),
    per_page: int = Query(20, ge=1, le=100, description="Repositories per page."),
) -> RepositoryListResponse:
    """Return paginated GitHub repositories for the authenticated session."""
    session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    session = session_store.get_session(session_id)
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to list GitHub repositories.",
        )

    try:
        return await fetch_user_repositories(
            access_token=session.github_access_token,
            page=page,
            per_page=per_page,
        )
    except GitHubRepoError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
