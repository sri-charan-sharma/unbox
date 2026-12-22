"""Pydantic schemas for GitHub repository discovery."""

from pydantic import BaseModel


class RepositorySummary(BaseModel):
    """Metadata for an accessible GitHub repository."""

    id: int
    name: str
    full_name: str
    description: str | None = None
    language: str | None = None
    default_branch: str | None = None
    private: bool
    html_url: str


class RepositoryListResponse(BaseModel):
    """Paginated list of GitHub repositories."""

    repositories: list[RepositorySummary]
    page: int
    per_page: int
    has_next: bool
    has_prev: bool
