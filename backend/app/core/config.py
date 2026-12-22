"""Application configuration loaded from environment variables."""

from dataclasses import dataclass, field
import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE_PATH = BACKEND_DIR / ".env"

# Load variables from backend/.env without overriding already-set process env vars.
load_dotenv(dotenv_path=ENV_FILE_PATH, override=False)


class ConfigurationError(RuntimeError):
    """Raised when required backend configuration is missing or invalid."""


def _require_env(name: str) -> str:
    """Return a required non-empty environment variable without exposing values in errors."""
    value = os.getenv(name, "").strip()
    if not value:
        raise ConfigurationError(
            f"Missing required environment variable '{name}'. "
            f"Ensure it is set in '{ENV_FILE_PATH}' or the process environment."
        )
    return value


def _parse_bool(value: str | None, default: bool) -> bool:
    if value is None or not value.strip():
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    """Centralized backend settings."""

    GITHUB_CLIENT_ID: str
    GITHUB_CLIENT_SECRET: str = field(repr=False)
    APP_ENV: str = "development"
    FRONTEND_URL: str = "http://localhost:5173"
    GITHUB_REDIRECT_URI: str = "http://localhost:8000/auth/github/callback"
    ALLOWED_ORIGINS: tuple[str, ...] = ("http://localhost:5173", "http://127.0.0.1:5173")
    COOKIE_SECURE: bool = False
    SESSION_COOKIE_NAME: str = "unbox_session"
    OAUTH_STATE_COOKIE_NAME: str = "unbox_oauth_state"
    SESSION_TTL_SECONDS: int = 86400
    OAUTH_STATE_TTL_SECONDS: int = 600
    MAX_ARCHIVE_DOWNLOAD_BYTES: int = 50 * 1024 * 1024
    MAX_EXTRACTED_SIZE_BYTES: int = 100 * 1024 * 1024
    MAX_ARCHIVE_FILES: int = 10_000
    INGESTION_TIMEOUT_SECONDS: float = 30.0
    MAX_SINGLE_FILE_BYTES: int = 200 * 1024
    MAX_TOTAL_CONTENT_BYTES: int = 2 * 1024 * 1024
    MAX_EXTRACTED_FILES: int = 500
    AI_PROVIDER: str = "gemini"
    GEMINI_API_KEY: str | None = field(default=None, repr=False)
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    AI_MAX_CONTEXT_CHARS: int = 60_000
    AI_TIMEOUT_SECONDS: float = 60.0

    @classmethod
    def from_env(cls) -> "Settings":
        """Load and validate required settings from the environment."""
        missing = [
            var_name
            for var_name in ("GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET")
            if not os.getenv(var_name, "").strip()
        ]
        if missing:
            missing_list = ", ".join(missing)
            raise ConfigurationError(
                f"Missing required configuration variable(s): {missing_list}. "
                f"Ensure they are defined in '{ENV_FILE_PATH}' or the process environment."
            )

        app_env = os.getenv("APP_ENV", "development").strip().lower() or "development"
        frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173").strip().rstrip("/")
        redirect_uri = os.getenv(
            "GITHUB_REDIRECT_URI", "http://localhost:8000/auth/github/callback"
        ).strip()
        raw_origins = os.getenv("ALLOWED_ORIGINS", "")
        allowed_origins = (
            tuple(o.strip().rstrip("/") for o in raw_origins.split(",") if o.strip())
            if raw_origins.strip()
            else (frontend_url, "http://127.0.0.1:5173")
        )
        cookie_secure = _parse_bool(
            os.getenv("COOKIE_SECURE"),
            default=(app_env == "production"),
        )
        ai_provider = os.getenv("AI_PROVIDER", "gemini").strip().lower() or "gemini"
        gemini_api_key = os.getenv("GEMINI_API_KEY", "").strip() or None
        gemini_model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"

        return cls(
            GITHUB_CLIENT_ID=_require_env("GITHUB_CLIENT_ID"),
            GITHUB_CLIENT_SECRET=_require_env("GITHUB_CLIENT_SECRET"),
            APP_ENV=app_env,
            FRONTEND_URL=frontend_url,
            GITHUB_REDIRECT_URI=redirect_uri,
            ALLOWED_ORIGINS=allowed_origins,
            COOKIE_SECURE=cookie_secure,
            AI_PROVIDER=ai_provider,
            GEMINI_API_KEY=gemini_api_key,
            GEMINI_MODEL=gemini_model,
        )


settings = Settings.from_env()
