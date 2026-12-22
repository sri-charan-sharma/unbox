"""Phase 4 repository relationship and architecture analyzer."""

import ast
from collections import defaultdict
import json
from pathlib import PurePosixPath
import posixpath
import re
import sys

from app.models.architecture import (
    AnalysisStatistics,
    ArchitectureAnalysisResult,
    ArchitectureLayer,
    DependencyGraph,
    EntryPointRecord,
    ExternalDependencyRecord,
    FrontendBackendConnection,
    GraphNode,
    InternalImportEdge,
    UnresolvedImportRecord,
)
from app.models.ingestion import ExtractedFile
from app.models.normalization import NormalizedFile, NormalizedRepository

JS_LANGUAGES = {"JavaScript", "JavaScript (JSX)", "TypeScript", "TypeScript (TSX)"}
JS_EXTENSIONS = (".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".css", ".scss", ".json")
JS_IMPORT_RE = re.compile(
    r"""(?:import\s+(?:[\w*\s{},$]+\s+from\s+)?['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\))"""
)
HTML_SCRIPT_SRC_RE = re.compile(r"""<script[^>]+src=["']([^"']+)["']""", re.IGNORECASE)
HTTP_PATH_RE = re.compile(
    r"""(?:fetch|axios\.\w+)\(\s*[`'"](?:https?://[^/'"]+)?(/[^`'"]+)[`'"]"""
)
FASTAPI_PREFIX_RE = re.compile(r"""APIRouter\([^)]*prefix\s*=\s*['"]([^'"]+)['"]""")
FASTAPI_ROUTE_RE = re.compile(
    r"""@(?:app|router)\.(?:get|post|put|delete|patch)\(\s*['"]([^'"]+)['"]"""
)
EXPRESS_ROUTE_RE = re.compile(
    r"""\b(?:app|router)\.(?:get|post|put|delete|patch)\(\s*['"]([^'"]+)['"]"""
)
SUPABASE_TABLE_RE = re.compile(r"""\.from\(\s*['"]([A-Za-z0-9_]+)['"]\s*\)""")
SQL_CREATE_TABLE_RE = re.compile(
    r"""CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:[A-Za-z0-9_]+\.)?([A-Za-z0-9_]+)""",
    re.IGNORECASE,
)


def _load_js_alias_prefixes(
    normalized: NormalizedRepository,
    content_by_path: dict[str, str],
    file_set: set[str],
) -> dict[str, list[str]]:
    """Extract JS/TS path alias prefixes from tsconfig/jsconfig or common defaults."""
    aliases: dict[str, list[str]] = {}
    for nf in normalized.files:
        if nf.name.lower() in {"tsconfig.json", "jsconfig.json"}:
            try:
                cfg = json.loads(content_by_path.get(nf.path, "{}"))
            except json.JSONDecodeError:
                continue
            paths = cfg.get("compilerOptions", {}).get("paths", {})
            base_url = cfg.get("compilerOptions", {}).get("baseUrl", ".")
            base_dir = "" if nf.directory == "." else nf.directory
            resolved_base = posixpath.normpath(posixpath.join(base_dir, base_url))
            if resolved_base == ".":
                resolved_base = ""
            if isinstance(paths, dict):
                for key, targets in paths.items():
                    if not isinstance(key, str) or not isinstance(targets, list):
                        continue
                    prefix = key.rstrip("*")
                    mapped: list[str] = []
                    for t in targets:
                        if isinstance(t, str):
                            clean_t = t.rstrip("*").lstrip("./")
                            joined = posixpath.normpath(
                                posixpath.join(resolved_base, clean_t)
                            )
                            mapped.append("" if joined == "." else joined.rstrip("/") + "/")
                    if mapped:
                        aliases[prefix] = mapped

    if "@/" not in aliases and any(p.startswith("src/") for p in file_set):
        aliases["@/"] = ["src/"]
    return aliases


def _normalize_pkg_name(specifier: str) -> str:
    if specifier.startswith("@"):
        parts = specifier.split("/")
        return "/".join(parts[:2]) if len(parts) >= 2 else specifier
    return specifier.split("/")[0]


def _resolve_js_import(
    source_dir: str,
    specifier: str,
    file_set: set[str],
    alias_prefixes: dict[str, list[str]] | None = None,
) -> str | None:
    candidate_bases: list[str] = []
    if specifier.startswith("./") or specifier.startswith("../"):
        base_dir = "" if source_dir == "." else source_dir
        candidate_bases.append(posixpath.normpath(posixpath.join(base_dir, specifier)))
    elif specifier.startswith("/"):
        candidate_bases.append(specifier.lstrip("/"))
    elif alias_prefixes:
        for prefix, targets in alias_prefixes.items():
            if specifier.startswith(prefix):
                rest = specifier[len(prefix) :].lstrip("/")
                for t in targets:
                    candidate_bases.append(f"{t}{rest}")
    if not candidate_bases:
        return None

    candidates: list[str] = []
    for joined in candidate_bases:
        candidates.append(joined)
        for ext in JS_EXTENSIONS:
            candidates.append(f"{joined}{ext}")
        for ext in (".js", ".jsx", ".ts", ".tsx"):
            candidates.append(f"{joined}/index{ext}")

    for candidate in candidates:
        if candidate in file_set:
            return candidate
    return None


def _python_search_roots(file_set: set[str]) -> list[str]:
    roots = {""}
    for path in file_set:
        parts = PurePosixPath(path).parts
        if len(parts) >= 2 and parts[0] in {"backend", "src", "app", "server"}:
            roots.add(parts[0])
        if path.endswith("/main.py"):
            roots.add(str(PurePosixPath(path).parent))
    return sorted(roots)


def _resolve_python_module(
    module_name: str,
    level: int,
    source_dir: str,
    search_roots: list[str],
    file_set: set[str],
) -> str | None:
    module_rel = module_name.replace(".", "/") if module_name else ""
    candidate_bases: list[str] = []

    if level > 0:
        cur = "" if source_dir == "." else source_dir
        for _ in range(level - 1):
            cur = posixpath.dirname(cur)
        base = posixpath.normpath(posixpath.join(cur, module_rel)) if module_rel else cur
        if base and base != ".":
            candidate_bases.append(base.lstrip("./"))
    else:
        for root in search_roots:
            joined = posixpath.join(root, module_rel) if root else module_rel
            candidate_bases.append(joined)

    for base in candidate_bases:
        for suffix in (".py", "/__init__.py"):
            candidate = f"{base}{suffix}"
            if candidate in file_set:
                return candidate
    return None


def _extract_python_imports(content: str) -> list[tuple[str, int]]:
    """Return list of (module_name, relative_level) pairs using AST."""
    try:
        tree = ast.parse(content)
    except SyntaxError:
        return []

    found: list[tuple[str, int]] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                found.append((alias.name, 0))
        elif isinstance(node, ast.ImportFrom):
            level = node.level or 0
            if node.module:
                found.append((node.module, level))
            else:
                for alias in node.names:
                    found.append((alias.name, level))
    return found


def _detect_cycles(adjacency: dict[str, set[str]]) -> list[list[str]]:
    """Detect directed cycles in internal import graph."""
    visited: set[str] = set()
    in_stack: set[str] = set()
    stack: list[str] = []
    cycles_seen: set[tuple[str, ...]] = set()
    cycles: list[list[str]] = []

    def dfs(node: str) -> None:
        visited.add(node)
        in_stack.add(node)
        stack.append(node)

        for neighbor in sorted(adjacency.get(node, set())):
            if neighbor not in visited:
                dfs(neighbor)
            elif neighbor in in_stack:
                idx = stack.index(neighbor)
                cycle = stack[idx:] + [neighbor]
                # Canonicalize rotation for deduplication
                core = cycle[:-1]
                min_idx = min(range(len(core)), key=lambda i: core[i])
                canonical = tuple(core[min_idx:] + core[:min_idx])
                if canonical not in cycles_seen:
                    cycles_seen.add(canonical)
                    cycles.append(list(canonical) + [canonical[0]])

        stack.pop()
        in_stack.remove(node)

    for node in sorted(adjacency.keys()):
        if node not in visited:
            dfs(node)

    return cycles


def _detect_entry_points(
    normalized: NormalizedRepository,
    content_by_path: dict[str, str],
    file_set: set[str],
) -> list[EntryPointRecord]:
    entries: dict[str, EntryPointRecord] = {}

    def add_entry(path: str, kind: str, confidence: str, reason: str) -> None:
        if path in entries:
            if reason not in entries[path].evidence:
                entries[path].evidence.append(reason)
            return
        entries[path] = EntryPointRecord(
            path=path, kind=kind, confidence=confidence, evidence=[reason]
        )

    # 1. HTML script tags pointing to frontend bootstrap files
    for nf in normalized.files:
        if nf.extension.lower() == ".html":
            html_content = content_by_path.get(nf.path, "")
            for src in HTML_SCRIPT_SRC_RE.findall(html_content):
                resolved = _resolve_js_import(nf.directory, src, file_set)
                if resolved:
                    add_entry(
                        resolved,
                        "frontend_bootstrap",
                        "verified",
                        f"Referenced by <script src> in '{nf.path}'",
                    )

    # 2. Source-code bootstrap & server initialization evidence
    for nf in normalized.files:
        if nf.category != "source":
            continue
        content = content_by_path.get(nf.path, "")
        if nf.language in JS_LANGUAGES:
            if "createRoot(" in content or "ReactDOM.render(" in content:
                add_entry(
                    nf.path,
                    "frontend_bootstrap",
                    "verified",
                    f"React root mount (createRoot/ReactDOM.render) in '{nf.path}'",
                )
            if "express(" in content and ".listen(" in content:
                add_entry(
                    nf.path,
                    "backend_app",
                    "verified",
                    f"Express server initialization and .listen() in '{nf.path}'",
                )
        elif nf.language == "Python":
            if "FastAPI(" in content or "Flask(" in content:
                add_entry(
                    nf.path,
                    "backend_app",
                    "verified",
                    f"ASGI/WSGI application instantiation (FastAPI/Flask) in '{nf.path}'",
                )
            if '__name__ == "__main__"' in content or "__name__ == '__main__'" in content:
                if "uvicorn.run(" in content or "app.run(" in content:
                    add_entry(
                        nf.path,
                        "backend_app",
                        "verified",
                        f"Server startup runner (__main__) in '{nf.path}'",
                    )

    # 3. Package.json main/script references
    for nf in normalized.files:
        if nf.name.lower() == "package.json":
            try:
                pkg = json.loads(content_by_path.get(nf.path, "{}"))
            except json.JSONDecodeError:
                continue
            main_field = pkg.get("main")
            if isinstance(main_field, str):
                resolved = _resolve_js_import(nf.directory, f"./{main_field.lstrip('./')}", file_set)
                if resolved:
                    add_entry(
                        resolved,
                        "package_entry",
                        "verified",
                        f"Declared as 'main' in '{nf.path}'",
                    )

    return [entries[k] for k in sorted(entries.keys())]


def _infer_layers(normalized: NormalizedRepository) -> list[ArchitectureLayer]:
    layer_buckets: dict[str, dict] = {}

    def add_to_layer(name: str, role: str, path: str, reason: str) -> None:
        if name not in layer_buckets:
            layer_buckets[name] = {
                "role": role,
                "files": [],
                "evidence": set(),
            }
        layer_buckets[name]["files"].append(path)
        layer_buckets[name]["evidence"].add(reason)

    for nf in normalized.files:
        parts = set(PurePosixPath(nf.path.lower()).parts)
        if nf.category == "test":
            add_to_layer("Tests", nf.role, nf.path, f"Test file '{nf.path}'")
        elif nf.category in {"documentation", "manifest", "config"}:
            add_to_layer(
                "Configuration & Manifests",
                "shared",
                nf.path,
                f"{nf.category.capitalize()} file '{nf.path}'",
            )
        elif nf.role == "frontend":
            if "components" in parts or "pages" in parts:
                add_to_layer("Frontend UI", "frontend", nf.path, f"UI module '{nf.path}'")
            elif "hooks" in parts:
                add_to_layer("Frontend Hooks", "frontend", nf.path, f"Hook module '{nf.path}'")
            elif "services" in parts:
                add_to_layer("Frontend Services", "frontend", nf.path, f"API client '{nf.path}'")
            else:
                add_to_layer("Frontend Application", "frontend", nf.path, f"Frontend source '{nf.path}'")
        elif nf.role == "backend":
            if "api" in parts or nf.name == "main.py":
                add_to_layer("Backend API", "backend", nf.path, f"API/entrypoint '{nf.path}'")
            elif "services" in parts:
                add_to_layer("Backend Services", "backend", nf.path, f"Service module '{nf.path}'")
            elif "analyzers" in parts:
                add_to_layer("Backend Analyzers", "backend", nf.path, f"Analyzer module '{nf.path}'")
            elif "models" in parts:
                add_to_layer("Data Models", "backend", nf.path, f"Schema/model '{nf.path}'")
            elif "core" in parts:
                add_to_layer("Backend Core", "backend", nf.path, f"Core module '{nf.path}'")
            else:
                add_to_layer("Backend Application", "backend", nf.path, f"Backend source '{nf.path}'")
        else:
            add_to_layer("Other Modules", nf.role, nf.path, f"File '{nf.path}'")

    return [
        ArchitectureLayer(
            name=name,
            role=info["role"],
            files=sorted(info["files"]),
            confidence="verified",
            evidence=sorted(info["evidence"])[:5],
        )
        for name, info in sorted(layer_buckets.items())
    ]


def _detect_frontend_backend_connections(
    normalized: NormalizedRepository,
    content_by_path: dict[str, str],
) -> list[FrontendBackendConnection]:
    backend_routes: dict[str, list[str]] = defaultdict(list)
    sql_tables: dict[str, list[str]] = defaultdict(list)

    for nf in normalized.files:
        content = content_by_path.get(nf.path, "")
        if nf.extension.lower() == ".sql":
            for table in SQL_CREATE_TABLE_RE.findall(content):
                sql_tables[table.lower()].append(nf.path)

        if nf.role != "backend" or nf.category != "source":
            continue
        prefix_match = FASTAPI_PREFIX_RE.search(content)
        prefix = prefix_match.group(1).rstrip("/") if prefix_match else ""
        for route in FASTAPI_ROUTE_RE.findall(content):
            full_route = f"{prefix}{route}" if prefix else route
            backend_routes[full_route].append(nf.path)
        for route in EXPRESS_ROUTE_RE.findall(content):
            backend_routes[route].append(nf.path)

    connections: list[FrontendBackendConnection] = []
    seen: set[tuple[str, str]] = set()

    for nf in normalized.files:
        if nf.role != "frontend" or nf.category != "source":
            continue
        content = content_by_path.get(nf.path, "")
        for raw_target in HTTP_PATH_RE.findall(content):
            target_path = raw_target.split("?")[0].split("${")[0].rstrip("/") or "/"
            if (nf.path, target_path) in seen:
                continue
            seen.add((nf.path, target_path))

            matched_files: set[str] = set()
            for route, files in backend_routes.items():
                if target_path == route or (route != "/" and target_path.startswith(route)):
                    matched_files.update(files)

            if matched_files:
                sorted_matches = sorted(matched_files)
                connections.append(
                    FrontendBackendConnection(
                        source_file=nf.path,
                        target_hint=target_path,
                        matched_backend_files=sorted_matches,
                        confidence="verified",
                        evidence=[nf.path, *sorted_matches],
                    )
                )
            else:
                connections.append(
                    FrontendBackendConnection(
                        source_file=nf.path,
                        target_hint=target_path,
                        matched_backend_files=[],
                        confidence="probable",
                        evidence=[nf.path],
                    )
                )

        for table_name in SUPABASE_TABLE_RE.findall(content):
            hint = f"supabase:{table_name}"
            if (nf.path, hint) in seen:
                continue
            seen.add((nf.path, hint))
            matched_sql = sorted(set(sql_tables.get(table_name.lower(), [])))
            connections.append(
                FrontendBackendConnection(
                    source_file=nf.path,
                    target_hint=hint,
                    matched_backend_files=matched_sql,
                    confidence="verified" if matched_sql else "probable",
                    evidence=[nf.path, *matched_sql],
                )
            )

    return connections


def analyze_repository_architecture(
    normalized: NormalizedRepository,
    extracted_files: list[ExtractedFile],
) -> ArchitectureAnalysisResult:
    """Analyze internal/external imports, dependency graph, entry points, and architecture."""
    content_by_path = {ef.path: ef.content for ef in extracted_files}
    file_set = {nf.path for nf in normalized.files}
    search_roots = _python_search_roots(file_set)
    alias_prefixes = _load_js_alias_prefixes(normalized, content_by_path, file_set)

    declared_by_pkg: dict[str, set[str]] = defaultdict(set)
    for dep in normalized.dependencies:
        declared_by_pkg[dep.name.lower()].add(dep.source_file)

    internal_edges: list[InternalImportEdge] = []
    unresolved_imports: list[UnresolvedImportRecord] = []
    external_importers: dict[str, set[str]] = defaultdict(set)
    adjacency: dict[str, set[str]] = defaultdict(set)
    in_degree: dict[str, int] = defaultdict(int)
    out_degree: dict[str, int] = defaultdict(int)

    source_files = [nf for nf in normalized.files if nf.category in {"source", "test"}]

    for nf in source_files:
        content = content_by_path.get(nf.path, "")
        if nf.language in JS_LANGUAGES:
            for match in JS_IMPORT_RE.finditer(content):
                raw_spec = match.group(1) or match.group(2)
                if not raw_spec:
                    continue
                is_aliased = any(raw_spec.startswith(p) for p in alias_prefixes)
                if raw_spec.startswith(".") or raw_spec.startswith("/") or is_aliased:
                    resolved = _resolve_js_import(
                        nf.directory, raw_spec, file_set, alias_prefixes=alias_prefixes
                    )
                    if resolved:
                        internal_edges.append(
                            InternalImportEdge(
                                source=nf.path,
                                target=resolved,
                                raw_import=raw_spec,
                                confidence="verified",
                                evidence=[nf.path, resolved],
                            )
                        )
                        if resolved not in adjacency[nf.path]:
                            adjacency[nf.path].add(resolved)
                            out_degree[nf.path] += 1
                            in_degree[resolved] += 1
                    else:
                        unresolved_imports.append(
                            UnresolvedImportRecord(
                                source=nf.path,
                                raw_import=raw_spec,
                                reason="target_not_found_in_repository",
                            )
                        )
                else:
                    pkg = _normalize_pkg_name(raw_spec)
                    external_importers[pkg].add(nf.path)

        elif nf.language == "Python":
            for module_name, level in _extract_python_imports(content):
                resolved = _resolve_python_module(
                    module_name=module_name,
                    level=level,
                    source_dir=nf.directory,
                    search_roots=search_roots,
                    file_set=file_set,
                )
                raw_spec = f"{'.' * level}{module_name}"
                if resolved:
                    internal_edges.append(
                        InternalImportEdge(
                            source=nf.path,
                            target=resolved,
                            raw_import=raw_spec,
                            confidence="verified",
                            evidence=[nf.path, resolved],
                        )
                    )
                    if resolved not in adjacency[nf.path]:
                        adjacency[nf.path].add(resolved)
                        out_degree[nf.path] += 1
                        in_degree[resolved] += 1
                elif level > 0:
                    unresolved_imports.append(
                        UnresolvedImportRecord(
                            source=nf.path,
                            raw_import=raw_spec,
                            reason="relative_import_target_not_found",
                        )
                    )
                else:
                    top_pkg = module_name.split(".")[0]
                    if not top_pkg or top_pkg in sys.stdlib_module_names:
                        continue
                    external_importers[top_pkg].add(nf.path)

    external_dependencies = [
        ExternalDependencyRecord(
            package=pkg,
            imported_by=sorted(importers),
            declared_in=sorted(declared_by_pkg.get(pkg.lower(), set())),
            confidence="verified",
        )
        for pkg, importers in sorted(external_importers.items())
    ]

    nodes: list[GraphNode] = [
        GraphNode(
            id=nf.path,
            kind="internal_file",
            role=nf.role,
            language=nf.language,
            imports_count=out_degree[nf.path],
            imported_by_count=in_degree[nf.path],
        )
        for nf in source_files
    ]
    for ext in external_dependencies:
        nodes.append(
            GraphNode(
                id=f"pkg:{ext.package}",
                kind="external_package",
                imported_by_count=len(ext.imported_by),
            )
        )

    circular_dependencies = _detect_cycles(adjacency)
    entry_points = _detect_entry_points(normalized, content_by_path, file_set)
    architecture_layers = _infer_layers(normalized)
    fb_connections = _detect_frontend_backend_connections(normalized, content_by_path)

    stats = AnalysisStatistics(
        total_source_files=len(source_files),
        internal_import_count=len(internal_edges),
        external_dependency_count=len(external_dependencies),
        unresolved_import_count=len(unresolved_imports),
        circular_dependency_count=len(circular_dependencies),
        entry_point_count=len(entry_points),
        layer_count=len(architecture_layers),
    )

    return ArchitectureAnalysisResult(
        entry_points=entry_points,
        internal_imports=internal_edges,
        external_dependencies=external_dependencies,
        dependency_graph=DependencyGraph(nodes=nodes, edges=internal_edges),
        circular_dependencies=circular_dependencies,
        unresolved_imports=unresolved_imports,
        architecture_layers=architecture_layers,
        frontend_backend_connections=fb_connections,
        analysis_statistics=stats,
    )
