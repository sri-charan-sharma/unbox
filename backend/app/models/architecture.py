"""Pydantic schemas for Phase 4 repository relationship and architecture analysis."""

from pydantic import BaseModel, Field


class InternalImportEdge(BaseModel):
    """Directed import relationship between two files inside the repository."""

    source: str
    target: str
    raw_import: str
    confidence: str = "verified"
    evidence: list[str] = Field(default_factory=list)


class UnresolvedImportRecord(BaseModel):
    """An import that could not be resolved to an internal file or known package."""

    source: str
    raw_import: str
    reason: str
    confidence: str = "unresolved"


class ExternalDependencyRecord(BaseModel):
    """External package imported by repository source files."""

    package: str
    imported_by: list[str] = Field(default_factory=list)
    declared_in: list[str] = Field(default_factory=list)
    confidence: str = "verified"


class GraphNode(BaseModel):
    """Node in the repository dependency graph."""

    id: str
    kind: str
    role: str | None = None
    language: str | None = None
    imports_count: int = 0
    imported_by_count: int = 0


class DependencyGraph(BaseModel):
    """Structured dependency graph of source files, external packages, and edges."""

    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[InternalImportEdge] = Field(default_factory=list)


class EntryPointRecord(BaseModel):
    """Evidence-based application entry point."""

    path: str
    kind: str
    confidence: str = "verified"
    evidence: list[str] = Field(default_factory=list)


class ArchitectureLayer(BaseModel):
    """Inferred architectural layer with supporting file evidence."""

    name: str
    role: str
    files: list[str] = Field(default_factory=list)
    confidence: str = "verified"
    evidence: list[str] = Field(default_factory=list)


class FrontendBackendConnection(BaseModel):
    """Inferred HTTP/API connection between frontend and backend files."""

    source_file: str
    target_hint: str
    matched_backend_files: list[str] = Field(default_factory=list)
    confidence: str = "probable"
    evidence: list[str] = Field(default_factory=list)


class AnalysisStatistics(BaseModel):
    """Summary counts for Phase 4 architecture analysis."""

    total_source_files: int
    internal_import_count: int
    external_dependency_count: int
    unresolved_import_count: int
    circular_dependency_count: int
    entry_point_count: int
    layer_count: int


class ArchitectureAnalysisResult(BaseModel):
    """Structured Phase 4 repository relationship and architecture output."""

    entry_points: list[EntryPointRecord] = Field(default_factory=list)
    internal_imports: list[InternalImportEdge] = Field(default_factory=list)
    external_dependencies: list[ExternalDependencyRecord] = Field(default_factory=list)
    dependency_graph: DependencyGraph = Field(default_factory=DependencyGraph)
    circular_dependencies: list[list[str]] = Field(default_factory=list)
    unresolved_imports: list[UnresolvedImportRecord] = Field(default_factory=list)
    architecture_layers: list[ArchitectureLayer] = Field(default_factory=list)
    frontend_backend_connections: list[FrontendBackendConnection] = Field(
        default_factory=list
    )
    analysis_statistics: AnalysisStatistics
