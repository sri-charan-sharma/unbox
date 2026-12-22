"""Service for retrieving, safely extracting, and inspecting GitHub repositories."""

import os
from pathlib import Path, PurePosixPath
import stat
import tempfile
import zipfile

import httpx

from app.analyzers.architecture_analyzer import analyze_repository_architecture
from app.core.config import settings
from app.core.ingestion_rules import detect_language, is_excluded_dir, is_excluded_file
from app.models.ingestion import ExtractedFile, FileMetadata, RepoIngestResponse
from app.services.content_normalizer import normalize_repository


class RepoIngestionError(RuntimeError):
    """Raised when repository retrieval, extraction, or inspection fails."""

    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _is_binary_file(file_path: Path) -> bool:
    """Detect binary files by checking for null bytes in the initial chunk."""
    try:
        with file_path.open("rb") as handle:
            chunk = handle.read(1024)
        return b"\x00" in chunk
    except OSError:
        return True


def _validate_zip_member_path(filename: str) -> PurePosixPath:
    """Validate an archive member path against traversal and absolute paths."""
    if not filename or "\\" in filename or ":" in filename:
        raise RepoIngestionError(400, "Unsafe archive: invalid path characters detected.")
    posix_path = PurePosixPath(filename)
    if posix_path.is_absolute() or ".." in posix_path.parts:
        raise RepoIngestionError(400, "Unsafe archive: path traversal detected.")
    return posix_path


def extract_archive_safely(
    archive_path: Path,
    extract_root: Path,
    max_extracted_bytes: int | None = None,
    max_files: int | None = None,
) -> None:
    """Safely extract a ZIP archive into extract_root with size and path guards."""
    size_limit = (
        max_extracted_bytes
        if max_extracted_bytes is not None
        else settings.MAX_EXTRACTED_SIZE_BYTES
    )
    file_limit = max_files if max_files is not None else settings.MAX_ARCHIVE_FILES

    try:
        zf_ctx = zipfile.ZipFile(archive_path, "r")
    except zipfile.BadZipFile as exc:
        raise RepoIngestionError(400, "Invalid or corrupted repository ZIP archive.") from exc

    resolved_root = extract_root.resolve()
    total_extracted = 0

    with zf_ctx as zf:
        infos = zf.infolist()
        if len(infos) > file_limit:
            raise RepoIngestionError(
                413,
                f"Archive exceeds maximum allowed entry count ({file_limit}).",
            )

        for info in infos:
            # Reject symbolic links stored in Unix mode bits.
            mode = (info.external_attr >> 16) & 0o170000
            if stat.S_ISLNK(mode):
                raise RepoIngestionError(
                    400, "Unsafe archive: symbolic links are not allowed."
                )

            rel_path = _validate_zip_member_path(info.filename)
            if not rel_path.parts:
                continue

            target_path = (resolved_root / Path(*rel_path.parts)).resolve()
            if not target_path.is_relative_to(resolved_root):
                raise RepoIngestionError(400, "Unsafe archive: path traversal detected.")

            if info.is_dir():
                target_path.mkdir(parents=True, exist_ok=True)
                continue

            if total_extracted + info.file_size > size_limit:
                raise RepoIngestionError(
                    413, "Archive exceeds maximum extracted size limit."
                )

            target_path.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info, "r") as src, target_path.open("wb") as dst:
                while True:
                    chunk = src.read(65536)
                    if not chunk:
                        break
                    total_extracted += len(chunk)
                    if total_extracted > size_limit:
                        raise RepoIngestionError(
                            413, "Archive exceeds maximum extracted size limit."
                        )
                    dst.write(chunk)


def _resolve_repo_root(extract_root: Path) -> Path:
    """Strip GitHub's single top-level wrapper folder when present."""
    entries = list(extract_root.iterdir())
    if len(entries) == 1 and entries[0].is_dir():
        return entries[0]
    return extract_root


def inspect_repository_directory(
    repo_root: Path,
    max_single_file_bytes: int | None = None,
    max_total_content_bytes: int | None = None,
    max_extracted_files: int | None = None,
) -> dict:
    """Inspect extracted repository files, apply filters, and extract eligible text contents."""
    single_file_limit = (
        max_single_file_bytes
        if max_single_file_bytes is not None
        else settings.MAX_SINGLE_FILE_BYTES
    )
    total_content_limit = (
        max_total_content_bytes
        if max_total_content_bytes is not None
        else settings.MAX_TOTAL_CONTENT_BYTES
    )
    file_count_limit = (
        max_extracted_files
        if max_extracted_files is not None
        else settings.MAX_EXTRACTED_FILES
    )

    total_discovered = 0
    files_included = 0
    files_excluded = 0
    files_skipped_oversized = 0
    files_skipped_encoding = 0
    total_extracted_bytes = 0
    directories: set[str] = set()
    included_files: list[FileMetadata] = []
    extracted_files: list[ExtractedFile] = []

    for current_dir, dir_names, file_names in os.walk(repo_root, followlinks=False):
        current_path = Path(current_dir)
        rel_dir = current_path.relative_to(repo_root)

        # Prune excluded directories in-place so os.walk skips their subtrees.
        dir_names[:] = [d for d in sorted(dir_names) if not is_excluded_dir(d)]

        for fname in sorted(file_names):
            total_discovered += 1
            file_path = current_path / fname
            if file_path.is_symlink():
                files_excluded += 1
                continue

            ext = file_path.suffix
            if is_excluded_file(fname, ext) or _is_binary_file(file_path):
                files_excluded += 1
                continue

            try:
                size_bytes = file_path.stat().st_size
            except OSError:
                files_excluded += 1
                continue

            if (
                size_bytes > single_file_limit
                or len(extracted_files) >= file_count_limit
                or total_extracted_bytes + size_bytes > total_content_limit
            ):
                files_excluded += 1
                files_skipped_oversized += 1
                continue

            try:
                raw_bytes = file_path.read_bytes()
                content = raw_bytes.decode("utf-8")
            except UnicodeDecodeError:
                files_excluded += 1
                files_skipped_encoding += 1
                continue
            except OSError:
                files_excluded += 1
                continue

            rel_file = (rel_dir / fname).as_posix() if rel_dir != Path(".") else fname
            if rel_dir != Path("."):
                for parent in [rel_dir, *rel_dir.parents]:
                    if parent != Path("."):
                        directories.add(parent.as_posix())

            language = detect_language(fname, ext)
            files_included += 1
            total_extracted_bytes += size_bytes
            included_files.append(
                FileMetadata(path=rel_file, extension=ext, size_bytes=size_bytes)
            )
            extracted_files.append(
                ExtractedFile(
                    path=rel_file,
                    extension=ext,
                    language=language,
                    size_bytes=size_bytes,
                    content=content,
                )
            )

    return {
        "total_discovered": total_discovered,
        "files_included": files_included,
        "files_excluded": files_excluded,
        "files_skipped_oversized": files_skipped_oversized,
        "files_skipped_encoding": files_skipped_encoding,
        "total_extracted_bytes": total_extracted_bytes,
        "directory_structure": sorted(directories),
        "included_files": included_files,
        "extracted_files": extracted_files,
    }


async def download_repository_archive(
    access_token: str,
    owner: str,
    name: str,
    branch: str,
    destination_zip: Path,
    max_download_bytes: int | None = None,
) -> None:
    """Download a repository ZIP archive from GitHub with size and error guards."""
    download_limit = (
        max_download_bytes
        if max_download_bytes is not None
        else settings.MAX_ARCHIVE_DOWNLOAD_BYTES
    )
    url = f"https://api.github.com/repos/{owner}/{name}/zipball/{branch}"
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }

    try:
        async with httpx.AsyncClient(
            timeout=settings.INGESTION_TIMEOUT_SECONDS, follow_redirects=True
        ) as client:
            async with client.stream("GET", url, headers=headers) as response:
                if response.status_code == 401:
                    raise RepoIngestionError(
                        401,
                        "GitHub authorization expired or was revoked. Please reconnect GitHub.",
                    )
                if response.status_code == 429 or (
                    response.status_code == 403
                    and response.headers.get("X-RateLimit-Remaining") == "0"
                ):
                    raise RepoIngestionError(
                        429, "GitHub API rate limit exceeded. Please wait and try again."
                    )
                if response.status_code == 403:
                    raise RepoIngestionError(
                        403, "Access denied to this repository. Check GitHub App permissions."
                    )
                if response.status_code == 404:
                    raise RepoIngestionError(
                        404, "Repository or branch not found, or you do not have access."
                    )
                if response.status_code != 200:
                    raise RepoIngestionError(
                        502,
                        f"GitHub archive download failed with status {response.status_code}.",
                    )

                content_length = response.headers.get("Content-Length")
                if content_length and content_length.isdigit():
                    if int(content_length) > download_limit:
                        raise RepoIngestionError(
                            413, "Repository archive exceeds maximum download size limit."
                        )

                downloaded = 0
                with destination_zip.open("wb") as out_file:
                    async for chunk in response.aiter_bytes(chunk_size=65536):
                        downloaded += len(chunk)
                        if downloaded > download_limit:
                            raise RepoIngestionError(
                                413,
                                "Repository archive exceeds maximum download size limit.",
                            )
                        out_file.write(chunk)
    except httpx.RequestError as exc:
        raise RepoIngestionError(
            502, "Unable to reach GitHub API while downloading repository."
        ) from exc


async def ingest_repository(
    access_token: str,
    owner: str,
    name: str,
    branch: str,
) -> RepoIngestResponse:
    """Download, safely extract, inspect, and clean up a repository snapshot."""
    with tempfile.TemporaryDirectory(prefix="unbox_ingest_") as tmp_dir:
        tmp_path = Path(tmp_dir)
        archive_path = tmp_path / "repo.zip"
        extract_root = tmp_path / "extracted"
        extract_root.mkdir(parents=True, exist_ok=True)

        await download_repository_archive(
            access_token=access_token,
            owner=owner,
            name=name,
            branch=branch,
            destination_zip=archive_path,
        )
        extract_archive_safely(archive_path=archive_path, extract_root=extract_root)
        repo_root = _resolve_repo_root(extract_root)
        inspection = inspect_repository_directory(repo_root)

    normalized = normalize_repository(
        owner=owner,
        name=name,
        branch=branch,
        extracted_files=inspection["extracted_files"],
    )
    architecture = analyze_repository_architecture(
        normalized=normalized,
        extracted_files=inspection["extracted_files"],
    )

    return RepoIngestResponse(
        repository=f"{owner}/{name}",
        owner=owner,
        name=name,
        branch=branch,
        status="completed",
        total_files_discovered=inspection["total_discovered"],
        files_included=inspection["files_included"],
        files_excluded=inspection["files_excluded"],
        files_skipped_oversized=inspection["files_skipped_oversized"],
        files_skipped_encoding=inspection["files_skipped_encoding"],
        total_extracted_bytes=inspection["total_extracted_bytes"],
        directory_count=len(inspection["directory_structure"]),
        directory_structure=inspection["directory_structure"],
        files=inspection["included_files"],
        extracted_files=inspection["extracted_files"],
        normalized=normalized,
        architecture=architecture,
    )
