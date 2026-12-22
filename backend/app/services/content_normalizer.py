"""Content normalization service for extracted repository files."""

import ast
from collections import Counter
import json
from pathlib import PurePosixPath
import re
import tomllib

from app.core.ingestion_rules import detect_language
from app.models.ingestion import ExtractedFile
from app.models.normalization import (
    DeclaredDependency,
    DirectoryNode,
    NormalizedFile,
    NormalizedRepository,
)

MANIFEST_FILENAMES: frozenset[str] = frozenset(
    {
        "package.json",
        "package-lock.json",
        "pnpm-lock.yaml",
        "yarn.lock",
        "requirements.txt",
        "pyproject.toml",
        "setup.py",
        "setup.cfg",
        "pipfile",
        "poetry.lock",
        "cargo.toml",
        "go.mod",
        "pom.xml",
        "build.gradle",
        "gemfile",
        "composer.json",
    }
)

CONFIG_EXTENSIONS: frozenset[str] = frozenset(
    {".json", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".conf"}
)

DOC_EXTENSIONS: frozenset[str] = frozenset({".md", ".mdx", ".rst", ".txt"})

ASSET_EXTENSIONS: frozenset[str] = frozenset({".svg"})

FRONTEND_EXTENSIONS: frozenset[str] = frozenset(
    {".jsx", ".tsx", ".html", ".css", ".scss", ".vue", ".svelte"}
)

BACKEND_LANGUAGES: frozenset[str] = frozenset(
    {"Python", "Go", "Rust", "Java", "Kotlin", "C#", "Ruby", "PHP", "SQL"}
)

JS_IMPORT_RE = re.compile(
    r"""(?:import\s+(?:[\w*\s{},$]+\s+from\s+)?['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\))"""
)
GO_IMPORT_RE = re.compile(r"""^\s*(?:import\s+)?"([^"]+)"\s*$""", re.MULTILINE)
RUST_USE_RE = re.compile(r"""^\s*use\s+([A-Za-z0-9_:]+)""", re.MULTILINE)
REQ_SPEC_RE = re.compile(r"""^([A-Za-z0-9_.-]+(?:\[[A-Za-z0-9_,.-]+\])?)\s*(.*)$""")


def detect_language_with_signature(
    file_name: str, extension: str, content: str
) -> str | None:
    """Detect programming language via extension/filename and file signatures."""
    detected = detect_language(file_name, extension)
    if detected:
        return detected

    stripped = content.lstrip()
    first_line = stripped.splitlines()[0].lower() if stripped else ""
    if first_line.startswith("#!"):
        if "python" in first_line:
            return "Python"
        if "node" in first_line:
            return "JavaScript"
        if "bash" in first_line or "sh" in first_line:
            return "Shell"
    if stripped.startswith("<?php"):
        return "PHP"
    if stripped.lower().startswith("<!doctype html"):
        return "HTML"
    return None


def classify_file(path: str, file_name: str, extension: str) -> str:
    """Classify a file into source, config, documentation, manifest, test, asset, or other."""
    lower_path = path.lower()
    lower_name = file_name.lower()
    lower_ext = extension.lower()
    parts = PurePosixPath(lower_path).parts

    if (
        any(p in {"test", "tests", "__tests__", "spec", "specs"} for p in parts)
        or lower_name.startswith("test_")
        or lower_name.endswith("_test.py")
        or ".test." in lower_name
        or ".spec." in lower_name
    ):
        return "test"

    if lower_name in MANIFEST_FILENAMES or (
        lower_name.startswith("requirements") and lower_ext == ".txt"
    ):
        return "manifest"

    if lower_ext in DOC_EXTENSIONS or any(p in {"doc", "docs"} for p in parts):
        if lower_ext in DOC_EXTENSIONS or "readme" in lower_name or "license" in lower_name:
            return "documentation"

    if lower_ext in ASSET_EXTENSIONS:
        return "asset"

    if (
        lower_ext in CONFIG_EXTENSIONS
        or lower_name.startswith(".")
        or lower_name.startswith("dockerfile")
        or lower_name.startswith("docker-compose")
        or ".config." in lower_name
    ):
        return "config"

    if detect_language(file_name, extension) is not None:
        return "source"

    return "other"


def detect_role(
    path: str, extension: str, language: str | None, category: str, imports: list[str]
) -> str:
    """Infer whether a file belongs to frontend, backend, shared, or unknown."""
    lower_path = path.lower()
    parts = set(PurePosixPath(lower_path).parts)
    lower_ext = extension.lower()

    if parts & {"frontend", "client", "web", "ui", "pages", "components", "hooks"}:
        return "frontend"
    if parts & {"backend", "server", "api", "analyzers", "models"}:
        return "backend"

    if lower_ext in FRONTEND_EXTENSIONS:
        return "frontend"

    lower_imports = {imp.lower() for imp in imports}
    if any(pkg in lower_imports for pkg in ("react", "react-dom", "vue", "svelte", "next")):
        return "frontend"
    if any(pkg in lower_imports for pkg in ("fastapi", "flask", "django", "uvicorn", "starlette", "express")):
        return "backend"

    if "services" in parts:
        if lower_ext in {".js", ".mjs", ".cjs", ".ts"} and not (parts & {"backend", "server"}):
            return "frontend"
        return "backend"

    if language in BACKEND_LANGUAGES:
        return "backend"

    if category in {"documentation", "manifest"} and len(PurePosixPath(path).parts) == 1:
        return "shared"

    return "unknown"


def extract_imports(
    language: str | None, content: str, path: str, warnings: list[str]
) -> list[str]:
    """Extract import statements safely without executing code."""
    if not content:
        return []

    if language == "Python":
        try:
            tree = ast.parse(content)
        except SyntaxError:
            warnings.append(f"Could not parse Python AST for '{path}'; imports skipped.")
            return []

        imports: list[str] = []
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    imports.append(alias.name)
            elif isinstance(node, ast.ImportFrom) and node.module:
                imports.append(node.module)
        return sorted(set(imports))

    if language in {
        "JavaScript",
        "JavaScript (JSX)",
        "TypeScript",
        "TypeScript (TSX)",
    }:
        found: set[str] = set()
        for match in JS_IMPORT_RE.finditer(content):
            target = match.group(1) or match.group(2)
            if target:
                found.add(target)
        return sorted(found)

    if language == "Go":
        return sorted(set(GO_IMPORT_RE.findall(content)))

    if language == "Rust":
        return sorted(set(RUST_USE_RE.findall(content)))

    return []


def _extract_package_json_deps(
    path: str, content: str, warnings: list[str]
) -> list[DeclaredDependency]:
    try:
        data = json.loads(content)
    except json.JSONDecodeError:
        warnings.append(f"Malformed JSON in manifest '{path}'.")
        return []

    if not isinstance(data, dict):
        return []

    deps: list[DeclaredDependency] = []
    section_scopes = (
        ("dependencies", "runtime"),
        ("devDependencies", "dev"),
        ("peerDependencies", "optional"),
    )
    for section, scope in section_scopes:
        entries = data.get(section)
        if isinstance(entries, dict):
            for name, version in sorted(entries.items()):
                deps.append(
                    DeclaredDependency(
                        name=str(name),
                        version=str(version) if version is not None else None,
                        ecosystem="npm",
                        scope=scope,
                        source_file=path,
                    )
                )
    return deps


def _extract_requirements_txt_deps(path: str, content: str) -> list[DeclaredDependency]:
    deps: list[DeclaredDependency] = []
    for raw_line in content.splitlines():
        line = raw_line.split("#", 1)[0].strip()
        if not line or line.startswith("-"):
            continue
        match = REQ_SPEC_RE.match(line)
        if not match:
            continue
        name = match.group(1).strip()
        version = match.group(2).strip() or None
        deps.append(
            DeclaredDependency(
                name=name,
                version=version,
                ecosystem="python",
                scope="runtime",
                source_file=path,
            )
        )
    return deps


def _extract_pyproject_deps(
    path: str, content: str, warnings: list[str]
) -> list[DeclaredDependency]:
    try:
        data = tomllib.loads(content)
    except tomllib.TOMLDecodeError:
        warnings.append(f"Malformed TOML in manifest '{path}'.")
        return []

    deps: list[DeclaredDependency] = []
    project = data.get("project")
    if isinstance(project, dict):
        runtime_deps = project.get("dependencies")
        if isinstance(runtime_deps, list):
            for item in runtime_deps:
                if isinstance(item, str):
                    deps.extend(_extract_requirements_txt_deps(path, item))
        opt_deps = project.get("optional-dependencies")
        if isinstance(opt_deps, dict):
            for group_items in opt_deps.values():
                if isinstance(group_items, list):
                    for item in group_items:
                        if isinstance(item, str):
                            for parsed in _extract_requirements_txt_deps(path, item):
                                parsed.scope = "optional"
                                deps.append(parsed)

    poetry_deps = (
        data.get("tool", {}).get("poetry", {}).get("dependencies")
        if isinstance(data.get("tool"), dict)
        else None
    )
    if isinstance(poetry_deps, dict):
        for name, version in sorted(poetry_deps.items()):
            if str(name).lower() == "python":
                continue
            deps.append(
                DeclaredDependency(
                    name=str(name),
                    version=str(version) if isinstance(version, (str, int, float)) else None,
                    ecosystem="python",
                    scope="runtime",
                    source_file=path,
                )
            )
    return deps


def extract_dependencies(
    file_path: str, file_name: str, content: str, warnings: list[str]
) -> list[DeclaredDependency]:
    """Extract declared dependencies from supported package manifests."""
    lower_name = file_name.lower()
    if lower_name == "package.json":
        return _extract_package_json_deps(file_path, content, warnings)
    if lower_name == "requirements.txt" or (
        lower_name.startswith("requirements") and lower_name.endswith(".txt")
    ):
        return _extract_requirements_txt_deps(file_path, content)
    if lower_name == "pyproject.toml":
        return _extract_pyproject_deps(file_path, content, warnings)
    return []


def build_directory_hierarchy(normalized_files: list[NormalizedFile]) -> list[DirectoryNode]:
    """Build directory nodes with parent/child relationships and grouped files."""
    dir_files: dict[str, list[str]] = {".": []}
    dir_children: dict[str, set[str]] = {".": set()}

    for nf in normalized_files:
        dir_path = nf.directory
        dir_files.setdefault(dir_path, []).append(nf.path)
        dir_children.setdefault(dir_path, set())

        if dir_path != ".":
            posix = PurePosixPath(dir_path)
            current = posix
            while str(current) != ".":
                parent_str = str(current.parent) if str(current.parent) != "." else "."
                dir_files.setdefault(parent_str, [])
                dir_children.setdefault(parent_str, set()).add(str(current))
                dir_children.setdefault(str(current), set())
                current = current.parent

    nodes: list[DirectoryNode] = []
    for dpath in sorted(dir_files.keys()):
        if dpath == ".":
            parent = None
        else:
            p = PurePosixPath(dpath).parent
            parent = "." if str(p) == "." else str(p)

        nodes.append(
            DirectoryNode(
                path=dpath,
                parent=parent,
                subdirectories=sorted(dir_children.get(dpath, set())),
                files=sorted(dir_files[dpath]),
            )
        )
    return nodes


def normalize_repository(
    owner: str,
    name: str,
    branch: str,
    extracted_files: list[ExtractedFile],
) -> NormalizedRepository:
    """Transform raw extracted files into a normalized repository representation."""
    warnings: list[str] = []
    normalized_files: list[NormalizedFile] = []
    dependencies: list[DeclaredDependency] = []
    language_counts: Counter[str] = Counter()
    category_counts: Counter[str] = Counter()
    role_counts: Counter[str] = Counter()

    for ef in extracted_files:
        try:
            posix = PurePosixPath(ef.path)
            file_name = posix.name
            dir_str = str(posix.parent) if str(posix.parent) != "." else "."
            language = detect_language_with_signature(file_name, ef.extension, ef.content)
            category = classify_file(ef.path, file_name, ef.extension)
            imports = extract_imports(language, ef.content, ef.path, warnings)
            role = detect_role(ef.path, ef.extension, language, category, imports)
            line_count = len(ef.content.splitlines())

            nf = NormalizedFile(
                path=ef.path,
                name=file_name,
                extension=ef.extension,
                directory=dir_str,
                language=language,
                category=category,
                role=role,
                size_bytes=ef.size_bytes,
                line_count=line_count,
                imports=imports,
            )
            normalized_files.append(nf)

            if language:
                language_counts[language] += 1
            category_counts[category] += 1
            role_counts[role] += 1

            if category == "manifest":
                dependencies.extend(
                    extract_dependencies(ef.path, file_name, ef.content, warnings)
                )
        except Exception as exc:  # Defensive isolation per file
            warnings.append(f"Failed to normalize '{ef.path}': {exc}")

    directories = build_directory_hierarchy(normalized_files)

    return NormalizedRepository(
        status="completed_with_warnings" if warnings else "completed",
        repository=f"{owner}/{name}",
        owner=owner,
        name=name,
        branch=branch,
        directories=directories,
        files=normalized_files,
        language_stats=dict(sorted(language_counts.items())),
        category_stats=dict(sorted(category_counts.items())),
        role_stats=dict(sorted(role_counts.items())),
        dependencies=dependencies,
        warnings=warnings,
    )
