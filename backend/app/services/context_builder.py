"""Context selection and prompt budget builder for Phase 5 AI understanding."""

from collections import defaultdict
import re

from app.core.config import settings
from app.models.ingestion import ExtractedFile, RepoIngestResponse

STOPWORDS = frozenset(
    {
        "the",
        "and",
        "for",
        "with",
        "that",
        "this",
        "what",
        "how",
        "does",
        "work",
        "are",
        "which",
        "where",
        "from",
        "into",
        "about",
        "explain",
        "describe",
        "files",
        "file",
        "code",
        "app",
        "application",
    }
)


def _tokenize_question(question: str) -> list[str]:
    tokens = re.findall(r"[a-z0-9_]+", question.lower())
    return [t for t in tokens if len(t) >= 3 and t not in STOPWORDS]


def select_relevant_files(
    repo_data: RepoIngestResponse,
    question: str,
    focus_files: list[str] | None = None,
) -> list[ExtractedFile]:
    """Rank extracted files by relevance to the question, focus files, and graph."""
    extracted_by_path = {ef.path: ef for ef in repo_data.extracted_files}
    if not extracted_by_path:
        return []

    focus_set = set(focus_files or [])
    keywords = _tokenize_question(question)

    entry_paths = (
        {ep.path for ep in repo_data.architecture.entry_points}
        if repo_data.architecture
        else set()
    )
    neighbors: dict[str, set[str]] = defaultdict(set)
    if repo_data.architecture:
        for edge in repo_data.architecture.internal_imports:
            neighbors[edge.source].add(edge.target)
            neighbors[edge.target].add(edge.source)

    norm_by_path = (
        {nf.path: nf for nf in repo_data.normalized.files}
        if repo_data.normalized
        else {}
    )

    scores: dict[str, float] = {}
    for path, ef in extracted_by_path.items():
        score = 0.0
        lower_path = path.lower()
        nf = norm_by_path.get(path)

        if path in focus_set:
            score += 100.0
        if path in entry_paths:
            score += 15.0
        if nf and nf.category == "documentation" and "readme" in lower_path:
            score += 14.0
        if nf and nf.category == "manifest":
            score += 10.0

        for kw in keywords:
            if kw in lower_path:
                score += 20.0
            if nf and any(kw in imp.lower() for imp in nf.imports):
                score += 8.0
            if kw in ef.content[:4000].lower():
                score += 5.0

        if nf and nf.category == "source":
            score += 2.0

        scores[path] = score

    # Boost 1-hop graph neighbors of top-scoring files for feature tracing.
    top_seeds = [
        p for p, s in sorted(scores.items(), key=lambda item: item[1], reverse=True)[:5] if s >= 15.0
    ]
    for seed in top_seeds:
        for nb in neighbors.get(seed, set()):
            if nb in scores:
                scores[nb] += 10.0

    ranked_paths = sorted(
        scores.keys(),
        key=lambda p: (scores[p], -len(p)),
        reverse=True,
    )
    return [extracted_by_path[p] for p in ranked_paths]


def build_repository_context(
    repo_data: RepoIngestResponse,
    question: str,
    focus_files: list[str] | None = None,
    max_chars: int | None = None,
) -> tuple[str, list[str]]:
    """Construct a bounded, structured repository context for the AI model."""
    budget = max_chars if max_chars is not None else settings.AI_MAX_CONTEXT_CHARS
    sections: list[str] = []

    sections.append(
        f"REPOSITORY: {repo_data.repository}\n"
        f"BRANCH: {repo_data.branch}\n"
        f"FILES_INCLUDED: {repo_data.files_included}, FILES_EXCLUDED: {repo_data.files_excluded}\n"
        f"DIRECTORIES ({repo_data.directory_count}): {', '.join(repo_data.directory_structure[:60])}"
    )

    if repo_data.normalized:
        norm = repo_data.normalized
        sections.append(
            f"LANGUAGE_STATS: {norm.language_stats}\n"
            f"CATEGORY_STATS: {norm.category_stats}\n"
            f"ROLE_STATS: {norm.role_stats}"
        )
        if norm.dependencies:
            dep_lines = [
                f"- {d.name} ({d.version or 'unspecified'}) [{d.ecosystem}/{d.scope}] from {d.source_file}"
                for d in norm.dependencies[:60]
            ]
            sections.append("DECLARED_DEPENDENCIES:\n" + "\n".join(dep_lines))

        inv_lines = [
            f"- {nf.path} | lang={nf.language or 'unknown'} | cat={nf.category} | role={nf.role} | lines={nf.line_count}"
            for nf in norm.files[:120]
        ]
        sections.append("FILE_INVENTORY:\n" + "\n".join(inv_lines))

    if repo_data.architecture:
        arch = repo_data.architecture
        if arch.entry_points:
            ep_lines = [
                f"- {ep.path} ({ep.kind}, {ep.confidence}): {'; '.join(ep.evidence)}"
                for ep in arch.entry_points[:20]
            ]
            sections.append("ENTRY_POINTS:\n" + "\n".join(ep_lines))

        if arch.architecture_layers:
            layer_lines = [
                f"- {layer.name} ({layer.role}): {', '.join(layer.files[:15])}"
                for layer in arch.architecture_layers[:15]
            ]
            sections.append("ARCHITECTURE_LAYERS:\n" + "\n".join(layer_lines))

        if arch.internal_imports:
            edge_lines = [
                f"- {e.source} -> {e.target} (via '{e.raw_import}')"
                for e in arch.internal_imports[:80]
            ]
            sections.append("INTERNAL_IMPORTS:\n" + "\n".join(edge_lines))

        if arch.frontend_backend_connections:
            conn_lines = [
                f"- {c.source_file} -> {c.target_hint} [{c.confidence}] matched={c.matched_backend_files}"
                for c in arch.frontend_backend_connections[:30]
            ]
            sections.append("FRONTEND_BACKEND_CONNECTIONS:\n" + "\n".join(conn_lines))

    header_context = "\n\n".join(sections)
    remaining_budget = max(budget - len(header_context) - 200, 0)

    selected_files: list[str] = []
    file_blocks: list[str] = []
    ranked = select_relevant_files(repo_data, question, focus_files=focus_files)

    for ef in ranked:
        if remaining_budget <= 300:
            break
        per_file_cap = min(remaining_budget - 120, 8000)
        if per_file_cap <= 100:
            break
        snippet = ef.content[:per_file_cap]
        truncated_note = " [TRUNCATED]" if len(ef.content) > per_file_cap else ""
        block = (
            f"=== FILE: {ef.path} ({ef.language or ef.extension or 'text'}, {ef.size_bytes} B){truncated_note} ===\n"
            f"{snippet}"
        )
        if len(block) > remaining_budget:
            continue
        file_blocks.append(block)
        selected_files.append(ef.path)
        remaining_budget -= len(block) + 2

    full_context = header_context
    if file_blocks:
        full_context += "\n\nRELEVANT_FILE_CONTENTS:\n\n" + "\n\n".join(file_blocks)

    return full_context, selected_files
