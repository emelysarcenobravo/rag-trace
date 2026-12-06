"""
Limits that protect the Anthropic budget and the server.

Each counted action is a row in usage_events, so limits survive restarts.
Limits are checked and the action is recorded in one transaction.
"""

from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from app.core import settings
from app.db.database import get_connection

UsageKind = Literal["question", "upload"]


# Not frozen: Python must be able to attach a traceback when it's raised.
@dataclass
class LimitExceeded(Exception):
    """A limit was reached. `message` is safe to show to users."""

    message: str
    retry_after_seconds: int


def _count(cursor, sql: str, parameters: tuple) -> int:
    cursor.execute(sql, parameters)
    return cursor.fetchone()[0]


def check_and_record(user_id: UUID, kind: UsageKind) -> None:
    """
    Record one action for the user, or raise LimitExceeded if a limit is
    already reached (nothing is recorded then).
    """
    with get_connection() as connection, connection.cursor() as cursor:
        # Serialize limit checks so two simultaneous requests can't both slip
        # under a limit. The lock is released when the transaction ends.
        cursor.execute("SELECT pg_advisory_xact_lock(hashtext('ragtrace_usage_limits'))")

        if kind == "question":
            per_user = settings.questions_per_user_per_hour()
            if per_user and _count(
                cursor,
                "SELECT COUNT(*) FROM usage_events WHERE user_id = %s AND kind = 'question'"
                " AND created_at > NOW() - INTERVAL '1 hour'",
                (user_id,),
            ) >= per_user:
                raise LimitExceeded(
                    f"You've reached the limit of {per_user} questions per hour. "
                    "Please try again later.",
                    retry_after_seconds=3600,
                )

            site_wide = settings.questions_per_day_site_wide()
            if site_wide and _count(
                cursor,
                "SELECT COUNT(*) FROM usage_events WHERE kind = 'question'"
                " AND created_at >= date_trunc('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'",
                (),
            ) >= site_wide:
                raise LimitExceeded(
                    "RagTrace has reached its daily limit of questions. "
                    "Please try again tomorrow, or try the demo's suggested questions.",
                    retry_after_seconds=3600,
                )

        if kind == "upload":
            per_user = settings.uploads_per_user_per_day()
            if per_user and _count(
                cursor,
                "SELECT COUNT(*) FROM usage_events WHERE user_id = %s AND kind = 'upload'"
                " AND created_at > NOW() - INTERVAL '1 day'",
                (user_id,),
            ) >= per_user:
                raise LimitExceeded(
                    f"You've reached the limit of {per_user} uploads per day. "
                    "Please try again tomorrow.",
                    retry_after_seconds=86400,
                )

        cursor.execute(
            "INSERT INTO usage_events (user_id, kind) VALUES (%s, %s)",
            (user_id, kind),
        )
