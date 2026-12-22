"""Service for fetching accessible GitHub repositories."""

import httpx

from app.models.github import RepositoryListResponse, RepositorySummary

GITHUB_USER_REPOS_URL = "https://api.github.com/user/repos"


class GitHubRepoError(RuntimeError):
    """Raised when retrieving repositories from GitHub fails."""

    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _has_rel(link_header: str | None, rel: str) -> bool:
    if not link_header:
        return False
    return f'rel="{rel}"' in link_header


async def fetch_user_repositories(
    access_token: str,
    page: int = 1,
    per_page: int = 20,
) -> RepositoryListResponse:
    """Fetch paginated repositories accessible to the authenticated user."""
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    params = {
        "page": page,
        "per_page": per_page,
        "sort": "updated",
        "direction": "desc",
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(
                GITHUB_USER_REPOS_URL,
                headers=headers,
                params=params,
            )
    except httpx.RequestError as exc:
        raise GitHubRepoError(
            status_code=502,
            detail="Unable to reach GitHub API. Please try again.",
        ) from exc

    if response.status_code == 401:
        raise GitHubRepoError(
            status_code=401,
            detail="GitHub authorization expired or was revoked. Please reconnect GitHub.",
        )

    if response.status_code == 429 or (
        response.status_code == 403
        and response.headers.get("X-RateLimit-Remaining") == "0"
    ):
        raise GitHubRepoError(
            status_code=429,
            detail="GitHub API rate limit exceeded. Please wait and try again.",
        )

    if response.status_code == 403:
        raise GitHubRepoError(
            status_code=403,
            detail="GitHub denied access to repositories. Check app permissions.",
        )

    if response.status_code != 200:
        raise GitHubRepoError(
            status_code=502,
            detail=f"GitHub API returned unexpected status {response.status_code}.",
        )

    raw_repos = response.json()
    repositories = [
        RepositorySummary(
            id=repo["id"],
            name=repo["name"],
            full_name=repo["full_name"],
            description=repo.get("description"),
            language=repo.get("language"),
            default_branch=repo.get("default_branch"),
            private=bool(repo.get("private", False)),
            html_url=repo["html_url"],
        )
        for repo in raw_repos
    ]

    link_header = response.headers.get("Link")
    has_next = _has_rel(link_header, "next")
    has_prev = page > 1 or _has_rel(link_header, "prev")

    return RepositoryListResponse(
        repositories=repositories,
        page=page,
        per_page=per_page,
        has_next=has_next,
        has_prev=has_prev,
    )
