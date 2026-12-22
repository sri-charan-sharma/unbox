"""Deterministic concept extraction and acyclic prerequisite mapping."""

from collections import deque

from app.models.ingestion import RepoIngestResponse
from app.models.learning import ExtractedConcept, PrerequisiteEdge


def _topological_sort_concepts(
    concepts: list[ExtractedConcept],
) -> tuple[list[ExtractedConcept], list[PrerequisiteEdge]]:
    """Filter prerequisites to present concepts and enforce a cycle-free DAG order."""
    by_id = {c.id: c for c in concepts}
    in_degree: dict[str, int] = {c.id: 0 for c in concepts}
    dependents: dict[str, list[str]] = {c.id: [] for c in concepts}
    edges: list[PrerequisiteEdge] = []

    for c in concepts:
        valid_prereqs = [p for p in c.prerequisites if p in by_id and p != c.id]
        c.prerequisites = sorted(set(valid_prereqs))
        for p in c.prerequisites:
            in_degree[c.id] += 1
            dependents[p].append(c.id)
            edges.append(PrerequisiteEdge(source=p, target=c.id))

    queue = deque(sorted(cid for cid, deg in in_degree.items() if deg == 0))
    ordered_ids: list[str] = []
    while queue:
        current = queue.popleft()
        ordered_ids.append(current)
        for dep in sorted(dependents[current]):
            in_degree[dep] -= 1
            if in_degree[dep] == 0:
                queue.append(dep)

    # Defensive fallback if any cycle were ever introduced: append remaining nodes
    # and strip back-edges so the returned graph is strictly acyclic.
    if len(ordered_ids) < len(concepts):
        seen = set(ordered_ids)
        for c in concepts:
            if c.id not in seen:
                ordered_ids.append(c.id)
        position = {cid: idx for idx, cid in enumerate(ordered_ids)}
        edges = [e for e in edges if position[e.source] < position[e.target]]
        for c in concepts:
            c.prerequisites = [
                p for p in c.prerequisites if position[p] < position[c.id]
            ]

    return [by_id[cid] for cid in ordered_ids], edges


def extract_concepts_and_prerequisites(
    repo_data: RepoIngestResponse,
) -> tuple[list[ExtractedConcept], list[PrerequisiteEdge]]:
    """Extract evidence-backed concepts and prerequisite DAG from Phase 1-4 outputs."""
    norm = repo_data.normalized
    arch = repo_data.architecture
    content_by_path = {ef.path: ef.content for ef in repo_data.extracted_files}
    files = norm.files if norm else []
    deps = norm.dependencies if norm else []
    dep_names = {d.name.lower() for d in deps}

    concepts: list[ExtractedConcept] = []

    # 1. Project architecture & entry points (foundation)
    entry_paths = [ep.path for ep in arch.entry_points] if arch else []
    manifest_paths = [f.path for f in files if f.category == "manifest"]
    doc_paths = [f.path for f in files if f.category == "documentation"]
    arch_evidence = sorted(set(entry_paths + manifest_paths[:3] + doc_paths[:2]))
    if arch_evidence or files:
        if not arch_evidence:
            arch_evidence = [f.path for f in files[:4]]
        layer_names = [layer.name for layer in arch.architecture_layers] if arch else []
        concepts.append(
            ExtractedConcept(
                id="project_architecture",
                name="Application Structure & Entry Points",
                category="foundation",
                evidence_files=arch_evidence[:8],
                evidence_summary=[
                    f"Entry points: {', '.join(entry_paths) or 'none detected'}",
                    f"Layers: {', '.join(layer_names) or 'general'}",
                ],
                prerequisites=[],
            )
        )

    # 2. Frontend UI / Component architecture
    frontend_ui_files = [
        f.path
        for f in files
        if f.role == "frontend" and f.category == "source" and f.extension.lower() in {".jsx", ".tsx", ".vue", ".svelte"}
    ]
    if frontend_ui_files or "react" in dep_names:
        concepts.append(
            ExtractedConcept(
                id="frontend_components",
                name="Component-Based User Interface",
                category="frontend",
                evidence_files=sorted(frontend_ui_files)[:8],
                evidence_summary=["UI component modules and declarative rendering"],
                prerequisites=["project_architecture"],
            )
        )

    # 3. Frontend State & Hooks
    hook_files = [
        f.path
        for f in files
        if f.role == "frontend"
        and (
            "/hooks/" in f"/{f.path.lower()}"
            or "useState" in content_by_path.get(f.path, "")
            or "useEffect" in content_by_path.get(f.path, "")
        )
    ]
    if hook_files:
        concepts.append(
            ExtractedConcept(
                id="frontend_state",
                name="Frontend State & Lifecycle Management",
                category="frontend",
                evidence_files=sorted(hook_files)[:8],
                evidence_summary=["State hooks and side-effect synchronization"],
                prerequisites=["frontend_components"],
            )
        )

    # 4. HTTP & API Client Communication
    http_client_files = (
        [c.source_file for c in arch.frontend_backend_connections] if arch else []
    )
    if not http_client_files:
        http_client_files = [
            f.path
            for f in files
            if f.role == "frontend"
            and (
                "fetch(" in content_by_path.get(f.path, "")
                or "axios" in content_by_path.get(f.path, "")
            )
        ]
    if http_client_files:
        concepts.append(
            ExtractedConcept(
                id="http_api_client",
                name="HTTP Requests & Client-Server Integration",
                category="frontend",
                evidence_files=sorted(set(http_client_files))[:8],
                evidence_summary=["Frontend HTTP requests communicating with backend APIs"],
                prerequisites=["project_architecture"],
            )
        )

    # 5. Backend API Routing & Endpoints
    backend_api_files = [
        f.path
        for f in files
        if f.role == "backend"
        and f.category == "source"
        and (
            "/api/" in f"/{f.path.lower()}"
            or "APIRouter(" in content_by_path.get(f.path, "")
            or "FastAPI(" in content_by_path.get(f.path, "")
            or "@app." in content_by_path.get(f.path, "")
            or "@router." in content_by_path.get(f.path, "")
        )
    ]
    if backend_api_files:
        concepts.append(
            ExtractedConcept(
                id="backend_api_routing",
                name="Backend API Routing & Request Handling",
                category="backend",
                evidence_files=sorted(backend_api_files)[:8],
                evidence_summary=["HTTP endpoint definitions and request/response handling"],
                prerequisites=["http_api_client"] if http_client_files else ["project_architecture"],
            )
        )

    # 6. Domain Services & Business Logic
    service_files = [
        f.path
        for f in files
        if f.category == "source"
        and (
            "/services/" in f"/{f.path.lower()}"
            or "/utils/" in f"/{f.path.lower()}"
            or "/analyzers/" in f"/{f.path.lower()}"
        )
    ]
    if service_files:
        concepts.append(
            ExtractedConcept(
                id="domain_services",
                name="Modular Services & Domain Logic",
                category="architecture",
                evidence_files=sorted(service_files)[:8],
                evidence_summary=["Separation of business logic into reusable service/utility modules"],
                prerequisites=["project_architecture"],
            )
        )

    # 7. Data Modeling & Schema Validation
    model_files = [
        f.path
        for f in files
        if f.category == "source"
        and (
            "/models/" in f"/{f.path.lower()}"
            or "BaseModel" in content_by_path.get(f.path, "")
            or "sqlalchemy" in content_by_path.get(f.path, "").lower()
        )
    ]
    if model_files:
        concepts.append(
            ExtractedConcept(
                id="data_modeling",
                name="Data Modeling & Schema Validation",
                category="data",
                evidence_files=sorted(model_files)[:8],
                evidence_summary=["Structured data schemas, validation, or persistence models"],
                prerequisites=["backend_api_routing"] if backend_api_files else ["project_architecture"],
            )
        )

    # 8. Authentication & Session Security
    auth_files = [
        f.path
        for f in files
        if f.category == "source"
        and (
            "auth" in f.path.lower()
            or "security" in f.path.lower()
            or "oauth" in content_by_path.get(f.path, "").lower()
            or "jwt" in content_by_path.get(f.path, "").lower()
        )
    ]
    if auth_files:
        auth_prereqs = []
        if http_client_files:
            auth_prereqs.append("http_api_client")
        if backend_api_files:
            auth_prereqs.append("backend_api_routing")
        if not auth_prereqs:
            auth_prereqs.append("project_architecture")
        concepts.append(
            ExtractedConcept(
                id="auth_security",
                name="Authentication & Session Security",
                category="security",
                evidence_files=sorted(auth_files)[:8],
                evidence_summary=["Authentication flow, session management, or credential protection"],
                prerequisites=auth_prereqs,
            )
        )

    # 9. Automated Testing
    test_files = [f.path for f in files if f.category == "test"]
    if test_files:
        concepts.append(
            ExtractedConcept(
                id="automated_testing",
                name="Automated Testing & Verification",
                category="testing",
                evidence_files=sorted(test_files)[:8],
                evidence_summary=["Test suites verifying application behavior"],
                prerequisites=["project_architecture"],
            )
        )

    return _topological_sort_concepts(concepts)
