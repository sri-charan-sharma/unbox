"""Pydantic schemas for repository ingestion."""

from pydantic import BaseModel, Field

from app.models.architecture import ArchitectureAnalysisResult
from app.models.normalization import NormalizedRepository


class RepoIngestRequest(BaseModel):
    """Request payload for ingesting a GitHub repository snapshot."""

    owner: str = Field(..., min_length=1, max_length=100, pattern=r"^[A-Za-z0-9_.-]+$")
    name: str = Field(..., min_length=1, max_length=100, pattern=r"^[A-Za-z0-9_.-]+$")
    default_branch: str = Field(default="main", min_length=1, max_length=255)


class FileMetadata(BaseModel):
    """Metadata for a single included repository file."""

    path: str
    extension: str
    size_bytes: int


class ExtractedFile(BaseModel):
    """Extracted text content and metadata for an eligible repository file."""

    path: str
    extension: str
    language: str | None = None
    size_bytes: int
    content: str


class RepoIngestResponse(BaseModel):
    """Structured inventory and extracted file contents after repository ingestion."""

    repository_id: str = ""
    repository: str
    owner: str
    name: str
    branch: str
    status: str
    total_files_discovered: int
    files_included: int
    files_excluded: int
    files_skipped_oversized: int = 0
    files_skipped_encoding: int = 0
    total_extracted_bytes: int = 0
    directory_count: int
    directory_structure: list[str]
    files: list[FileMetadata]
    extracted_files: list[ExtractedFile] = Field(default_factory=list)
    normalized: NormalizedRepository | None = None
    architecture: ArchitectureAnalysisResult | None = None
