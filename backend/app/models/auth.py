"""Pydantic schemas for GitHub OAuth authentication."""

from pydantic import BaseModel


class GitHubUserProfile(BaseModel):
    """Public GitHub user profile exposed to the frontend."""

    id: int
    login: str
    name: str | None = None
    avatar_url: str | None = None


class AuthStatusResponse(BaseModel):
    """Authentication status returned by /auth/me."""

    authenticated: bool
    user: GitHubUserProfile | None = None


class LogoutResponse(BaseModel):
    """Response returned by /auth/logout."""

    authenticated: bool = False
    message: str
