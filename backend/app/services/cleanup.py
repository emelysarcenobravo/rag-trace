"""
Regular cleanup: guest uploads expire, old usage records are trimmed, and
unused guest/demo sign-ins are removed. Accounts' documents and the demo
samples are never deleted here.

Runs every CLEANUP_INTERVAL_MINUTES inside the server (see app/main.py), or
by hand with `python -m scripts.cleanup`.
"""

import logging
from pathlib import Path

from app.core import settings
from app.db.database import get_connection

logger = logging.getLogger(__name__)

BACKEND_DIRECTORY = Path(__file__).resolve().parents[2]
UPLOAD_DIRECTORY = BACKEND_DIRECTORY / "uploads"

# Limits look back at most one day; keep a little extra for troubleshooting.
USAGE_EVENT_DAYS = 2


def _remove_upload(storage_path: str | None) -> None:
    """Delete a stored upload, but only files inside the uploads folder."""
    if not storage_path:
        return
    path = (BACKEND_DIRECTORY / storage_path).resolve()
    if path.parent == UPLOAD_DIRECTORY.resolve():
        path.unlink(missing_ok=True)


def delete_expired_guest_documents(hours: int) -> int:
    """Delete guest uploads older than `hours` (chunks cascade). Returns how many."""
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            DELETE FROM documents
            WHERE owner_is_anonymous
              AND NOT is_demo
              AND created_at < NOW() - make_interval(hours => %s)
            RETURNING storage_path
            """,
            (hours,),
        )
        storage_paths = [row[0] for row in cursor.fetchall()]

    for storage_path in storage_paths:
        _remove_upload(storage_path)
    return len(storage_paths)


def delete_old_usage_events() -> int:
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            "DELETE FROM usage_events WHERE created_at < NOW() - make_interval(days => %s)",
            (USAGE_EVENT_DAYS,),
        )
        return cursor.rowcount


def delete_stale_anonymous_users(days: int) -> int:
    """
    Remove guest/demo sign-ins older than `days` that own no documents.
    Only on Supabase (other databases have no auth schema); returns 0 there.
    """
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute("SELECT to_regclass('auth.users') IS NOT NULL")
        if not cursor.fetchone()[0]:
            return 0
        cursor.execute(
            """
            DELETE FROM auth.users
            WHERE is_anonymous
              AND created_at < NOW() - make_interval(days => %s)
              AND NOT EXISTS (
                  SELECT 1 FROM documents WHERE documents.owner_id = auth.users.id
              )
            """,
            (days,),
        )
        return cursor.rowcount


def run_cleanup() -> dict[str, int]:
    result = {
        "guest_documents": delete_expired_guest_documents(settings.guest_document_hours()),
        "usage_events": delete_old_usage_events(),
        "anonymous_users": delete_stale_anonymous_users(settings.anonymous_user_days()),
    }
    logger.info("Cleanup finished: %s", result)
    return result
