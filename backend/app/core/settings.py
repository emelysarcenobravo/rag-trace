"""
Deployment settings, read from environment variables (or backend/.env).

Every value has a safe default for local development. Set them on the host
(e.g. Hugging Face Space secrets/variables) for production.
"""

import os

from dotenv import load_dotenv

load_dotenv()

DEFAULT_ALLOWED_ORIGINS = "http://localhost:5173"


def _int(name: str, default: int) -> int:
    value = os.getenv(name)
    if value is None or not value.strip():
        return default
    try:
        number = int(value)
    except ValueError as error:
        raise ValueError(f"{name} must be a whole number.") from error
    if number < 0:
        raise ValueError(f"{name} cannot be negative.")
    return number


def allowed_origins() -> list[str]:
    """Frontend addresses allowed to call the API (CORS), comma-separated."""
    raw = os.getenv("CORS_ALLOWED_ORIGINS", DEFAULT_ALLOWED_ORIGINS)
    return [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]


def questions_per_user_per_hour() -> int:
    """0 turns the limit off."""
    return _int("QUESTIONS_PER_USER_PER_HOUR", 20)


def uploads_per_user_per_day() -> int:
    """0 turns the limit off."""
    return _int("UPLOADS_PER_USER_PER_DAY", 5)


def questions_per_day_site_wide() -> int:
    """All users together, per UTC day. 0 turns the limit off."""
    return _int("QUESTIONS_PER_DAY_SITE_WIDE", 300)


def guest_document_hours() -> int:
    """How long guest uploads are kept before cleanup deletes them."""
    return _int("GUEST_DOCUMENT_HOURS", 24)


def anonymous_user_days() -> int:
    """How long unused guest/demo sign-ins are kept in Supabase Auth."""
    return _int("ANONYMOUS_USER_DAYS", 30)


def cleanup_interval_minutes() -> int:
    """How often the server runs cleanup. 0 turns the background job off."""
    return _int("CLEANUP_INTERVAL_MINUTES", 60)


def supabase_publishable_key() -> str | None:
    """
    Supabase's *publishable* (anon) key: public by design, the same one the
    frontend uses. Hosted Supabase wants it on every Storage request; the local
    `supabase start` stack doesn't, so it's optional. Never the secret key.
    """
    return os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip() or None
