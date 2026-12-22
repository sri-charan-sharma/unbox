"""Pydantic schemas for Phase 3 content normalization."""

from pydantic import BaseModel, Field


class DirectoryNode(BaseModel):
    """Represents a directory and its relationships within the repository."""

    path: str
    parent: str | None = None
    subdirectories: list[str] = Field(default_factory=list)
    files: list[str] = Field(default_factory=list)


class NormalizedFile(BaseModel):
    """Normalized structural metadata for an extracted repository file."""

    path: str
    name: str
    extension: str
    directory: str
    language: str | None = None
    category: str
    role: str
    size_bytes: int
    line_count: int
    imports: list[str] = Field(default_factory=list)


class DeclaredDependency(BaseModel):
    """A dependency declared in a package manifest."""

    name: str
    version: str | None = None
    ecosystem: str
    scope: str = "runtime"
    source_file: str


class NormalizedRepository(BaseModel):
    """Structured normalized representation for downstream analysis modules."""

    status: str = "completed"
    repository: str
    owner: str
    name: str
    branch: str
    directories: list[DirectoryNode] = Field(default_factory=list)
    files: list[NormalizedFile] = Field(default_factory=list)
    language_stats: dict[str, int] = Field(default_factory=dict)
    category_stats: dict[str, int] = Field(default_factory=dict)
    role_stats: dict[str, int] = Field(default_factory=dict)
    dependencies: list[DeclaredDependency] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
