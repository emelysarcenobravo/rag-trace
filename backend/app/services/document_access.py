"""
Who can see which documents.

A user sees the documents they uploaded plus the shared demo documents,
nothing else. Every query over documents uses VISIBLE_TO_USER_SQL, so the
rule lives in one place.
"""

from uuid import UUID

from app.db.database import get_connection

# Use with one parameter: the user's id.
VISIBLE_TO_USER_SQL = "(documents.owner_id = %s OR documents.is_demo)"


def document_is_visible(document_id: UUID, user_id: UUID) -> bool:
    """
    True if the document exists and the user may read it. Documents that
    belong to someone else look exactly like documents that don't exist.
    """
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            f"SELECT 1 FROM documents WHERE documents.id = %s AND {VISIBLE_TO_USER_SQL}",
            (document_id, user_id),
        )
        return cursor.fetchone() is not None
