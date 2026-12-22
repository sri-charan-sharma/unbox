"""GitHub OAuth authentication endpoints."""

from urllib.parse import urlencode

from fastapi import APIRouter, Request, Response, status
from fastapi.responses import RedirectResponse

from app.core.config import settings
from app.core.repo_store import repo_context_store
from app.core.security import OAuthStateStore, SessionStore
from app.models.auth import AuthStatusResponse, LogoutResponse
from app.services.github_oauth_service import (
    GitHubOAuthError,
    build_github_authorize_url,
    exchange_code_for_token,
    fetch_github_user,
)

router = APIRouter(prefix="/auth", tags=["auth"])

oauth_state_store = OAuthStateStore(ttl_seconds=settings.OAUTH_STATE_TTL_SECONDS)
session_store = SessionStore(ttl_seconds=settings.SESSION_TTL_SECONDS)


def _frontend_error_redirect(error_code: str) -> RedirectResponse:
    query = urlencode({"auth_error": error_code})
    return RedirectResponse(
        url=f"{settings.FRONTEND_URL}/?{query}",
        status_code=status.HTTP_302_FOUND,
    )


@router.get("/github/login")
def github_login() -> RedirectResponse:
    """Generate a secure OAuth state and redirect the user to GitHub."""
    state = oauth_state_store.create_state()
    authorize_url = build_github_authorize_url(state)

    response = RedirectResponse(url=authorize_url, status_code=status.HTTP_302_FOUND)
    response.set_cookie(
        key=settings.OAUTH_STATE_COOKIE_NAME,
        value=state,
        max_age=settings.OAUTH_STATE_TTL_SECONDS,
        httponly=True,
        samesite="lax",
        secure=settings.COOKIE_SECURE,
        path="/auth/github",
    )
    return response


@router.get("/github/callback")
async def github_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
) -> RedirectResponse:
    """Validate OAuth state, exchange the code, and establish a server-side session."""
    cookie_state = request.cookies.get(settings.OAUTH_STATE_COOKIE_NAME)

    if error:
        oauth_state_store.consume_state(state, cookie_state)
        response = _frontend_error_redirect(error)
        response.delete_cookie(key=settings.OAUTH_STATE_COOKIE_NAME, path="/auth/github")
        return response

    if not code or not oauth_state_store.consume_state(state, cookie_state):
        response = _frontend_error_redirect("invalid_state")
        response.delete_cookie(key=settings.OAUTH_STATE_COOKIE_NAME, path="/auth/github")
        return response

    try:
        access_token = await exchange_code_for_token(code=code, state=state)
        user_profile = await fetch_github_user(access_token=access_token)
    except GitHubOAuthError:
        response = _frontend_error_redirect("oauth_exchange_failed")
        response.delete_cookie(key=settings.OAUTH_STATE_COOKIE_NAME, path="/auth/github")
        return response

    session_id = session_store.create_session(
        user=user_profile,
        github_access_token=access_token,
    )

    response = RedirectResponse(url=f"{settings.FRONTEND_URL}/", status_code=status.HTTP_302_FOUND)
    response.delete_cookie(key=settings.OAUTH_STATE_COOKIE_NAME, path="/auth/github")
    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=session_id,
        max_age=settings.SESSION_TTL_SECONDS,
        httponly=True,
        samesite="lax",
        secure=settings.COOKIE_SECURE,
        path="/",
    )
    return response


@router.get("/me", response_model=AuthStatusResponse)
def get_current_user(request: Request) -> AuthStatusResponse:
    """Return the current authentication status and public GitHub user profile."""
    session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    session = session_store.get_session(session_id)
    if session is None:
        return AuthStatusResponse(authenticated=False, user=None)
    return AuthStatusResponse(authenticated=True, user=session.user)


@router.post("/logout", response_model=LogoutResponse)
def logout(request: Request, response: Response) -> LogoutResponse:
    """Invalidate the server-side session and clear the session cookie."""
    session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    session = session_store.get_session(session_id)
    if session is not None:
        repo_context_store.delete_user_repositories(session.user.id)
    session_store.delete_session(session_id)
    response.delete_cookie(
        key=settings.SESSION_COOKIE_NAME,
        httponly=True,
        samesite="lax",
        secure=settings.COOKIE_SECURE,
        path="/",
    )
    return LogoutResponse(authenticated=False, message="Logged out")
