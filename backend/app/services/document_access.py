"""
Who can see which documents.

A user sees the documents they uploaded plus the shared demo documents,
nothing else. Every query over documents uses VISIBLE_TO_USER_SQL, so the
rule lives in one place.
"""

from dataclasses import dataclass
from uuid import UUID

from app.db.database import get_connection

# Use with one parameter: the user's id.
VISIBLE_TO_USER_SQL = "(documents.owner_id = %s OR documents.is_demo)"


@dataclass(frozen=True)
class VisibleDocument:
    filename: str
    is_demo: bool
    # Where the PDF is kept; None when it wasn't kept (guest uploads).
    storage_path: str | None = None


def get_visible_document(document_id: UUID, user_id: UUID) -> VisibleDocument | None:
    """
    The document, if it exists and the user may read it. Documents that
    belong to someone else look exactly like documents that don't exist.
    """
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            "SELECT documents.filename, documents.is_demo, documents.storage_path FROM documents"
            f" WHERE documents.id = %s AND {VISIBLE_TO_USER_SQL}",
            (document_id, user_id),
        )
        row = cursor.fetchone()
    return VisibleDocument(filename=row[0], is_demo=row[1], storage_path=row[2]) if row else None
