"""Configurable exclusion rules for repository file inspection."""

EXCLUDED_DIRS: frozenset[str] = frozenset(
    {
        "node_modules",
        ".git",
        "dist",
        "build",
        "__pycache__",
        "pycache",
        ".venv",
        "venv",
        "vendor",
        ".next",
        ".nuxt",
        ".cache",
        "coverage",
        ".pytest_cache",
        ".mypy_cache",
        ".tox",
    }
)

EXCLUDED_FILENAMES: frozenset[str] = frozenset(
    {
        ".env",
        ".env.local",
        ".env.development",
        ".env.production",
        ".env.test",
        ".npmrc",
        ".pypirc",
        "id_rsa",
        "id_ed25519",
        "credentials.json",
        "secrets.json",
    }
)

EXCLUDED_EXTENSIONS: frozenset[str] = frozenset(
    {
        # Secrets & keys
        ".pem",
        ".key",
        ".p12",
        ".pfx",
        ".jks",
        ".keystore",
        # Compiled / binary artifacts
        ".pyc",
        ".pyo",
        ".pyd",
        ".so",
        ".dll",
        ".dylib",
        ".exe",
        ".bin",
        ".obj",
        ".o",
        ".a",
        ".class",
        ".jar",
        ".war",
        # Archives
        ".zip",
        ".tar",
        ".gz",
        ".7z",
        ".rar",
        # Media & fonts
        ".png",
        ".jpg",
        ".jpeg",
        ".gif",
        ".webp",
        ".ico",
        ".bmp",
        ".pdf",
        ".woff",
        ".woff2",
        ".ttf",
        ".eot",
        ".mp3",
        ".mp4",
        ".wav",
        # Databases
        ".sqlite",
        ".db",
    }
)


def is_excluded_dir(dir_name: str) -> bool:
    """Return True if a directory name should be skipped during inspection."""
    return dir_name.lower() in EXCLUDED_DIRS


def is_excluded_file(file_name: str, extension: str) -> bool:
    """Return True if a file should be excluded based on name or extension."""
    lower_name = file_name.lower()
    if lower_name in EXCLUDED_FILENAMES or lower_name.startswith(".env."):
        return True
    if extension.lower() in EXCLUDED_EXTENSIONS:
        return True
    return False


LANGUAGE_BY_EXTENSION: dict[str, str] = {
    ".py": "Python",
    ".js": "JavaScript",
    ".jsx": "JavaScript (JSX)",
    ".ts": "TypeScript",
    ".tsx": "TypeScript (TSX)",
    ".html": "HTML",
    ".css": "CSS",
    ".scss": "SCSS",
    ".json": "JSON",
    ".yaml": "YAML",
    ".yml": "YAML",
    ".toml": "TOML",
    ".md": "Markdown",
    ".txt": "Text",
    ".sql": "SQL",
    ".sh": "Shell",
    ".bash": "Shell",
    ".ps1": "PowerShell",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".kt": "Kotlin",
    ".c": "C",
    ".cpp": "C++",
    ".h": "C/C++ Header",
    ".cs": "C#",
    ".rb": "Ruby",
    ".php": "PHP",
    ".xml": "XML",
    ".ini": "INI",
    ".cfg": "Config",
}

LANGUAGE_BY_FILENAME: dict[str, str] = {
    "dockerfile": "Dockerfile",
    "makefile": "Makefile",
    "requirements.txt": "Pip Requirements",
    "pyproject.toml": "TOML",
    "package.json": "JSON",
    "tsconfig.json": "JSON",
    ".gitignore": "Git Ignore",
    "readme": "Markdown",
}


def detect_language(file_name: str, extension: str) -> str | None:
    """Detect a file's language or format from its filename or extension."""
    lower_name = file_name.lower()
    if lower_name in LANGUAGE_BY_FILENAME:
        return LANGUAGE_BY_FILENAME[lower_name]
    return LANGUAGE_BY_EXTENSION.get(extension.lower())
