"""Service for GitHub OAuth authorization, token exchange, and profile retrieval."""

from urllib.parse import urlencode

import httpx

from app.core.config import settings
from app.models.auth import GitHubUserProfile

GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token"
GITHUB_USER_URL = "https://api.github.com/user"


class GitHubOAuthError(RuntimeError):
    """Raised when GitHub OAuth token exchange or user lookup fails."""


def build_github_authorize_url(state: str) -> str:
    """Build the GitHub authorization URL without requesting unnecessary scopes."""
    params = urlencode(
        {
            "client_id": settings.GITHUB_CLIENT_ID,
            "redirect_uri": settings.GITHUB_REDIRECT_URI,
            "state": state,
        }
    )
    return f"{GITHUB_AUTHORIZE_URL}?{params}"


async def exchange_code_for_token(code: str, state: str) -> str:
    """Exchange a GitHub OAuth authorization code for an access token."""
    payload = {
        "client_id": settings.GITHUB_CLIENT_ID,
        "client_secret": settings.GITHUB_CLIENT_SECRET,
        "code": code,
        "redirect_uri": settings.GITHUB_REDIRECT_URI,
        "state": state,
    }
    headers = {"Accept": "application/json"}

    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.post(GITHUB_TOKEN_URL, data=payload, headers=headers)

    if response.status_code != 200:
        raise GitHubOAuthError(
            f"GitHub token exchange failed with HTTP {response.status_code}."
        )

    data = response.json()
    if "error" in data:
        error_code = data.get("error", "oauth_error")
        raise GitHubOAuthError(f"GitHub token exchange returned error: {error_code}.")

    access_token = data.get("access_token")
    if not access_token:
        raise GitHubOAuthError("GitHub token exchange did not return an access token.")

    return access_token


async def fetch_github_user(access_token: str) -> GitHubUserProfile:
    """Fetch the authenticated GitHub user's basic profile."""
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }

    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(GITHUB_USER_URL, headers=headers)

    if response.status_code != 200:
        raise GitHubOAuthError(
            f"Failed to retrieve GitHub user profile (HTTP {response.status_code})."
        )

    data = response.json()
    return GitHubUserProfile(
        id=data["id"],
        login=data["login"],
        name=data.get("name"),
        avatar_url=data.get("avatar_url"),
    )
