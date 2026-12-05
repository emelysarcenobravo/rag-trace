"""Guest cleanup against a real database."""

from datetime import UTC, datetime, timedelta
from uuid import uuid4

from app.db.database import get_connection
from app.services.cleanup import UPLOAD_DIRECTORY, delete_expired_guest_documents

OLD = datetime.now(UTC) - timedelta(hours=25)
RECENT = datetime.now(UTC) - timedelta(hours=1)


def insert_document(*, created_at, owner_id=None, owner_is_anonymous=False, is_demo=False):
    document_id = uuid4()
    storage_path = f"uploads/{document_id}.pdf"
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO documents
                (id, filename, file_type, storage_path, created_at, owner_id,
                 owner_is_anonymous, is_demo)
            VALUES (%s, 'cleanup-test.pdf', 'application/pdf', %s, %s, %s, %s, %s)
            """,
            (document_id, storage_path, created_at, owner_id, owner_is_anonymous, is_demo),
        )
    return document_id


def existing(ids):
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute("SELECT id FROM documents WHERE id = ANY(%s)", (ids,))
        return {row[0] for row in cursor.fetchall()}


def test_only_expired_guest_documents_and_their_files_are_deleted():
    old_guest = insert_document(created_at=OLD, owner_id=uuid4(), owner_is_anonymous=True)
    recent_guest = insert_document(created_at=RECENT, owner_id=uuid4(), owner_is_anonymous=True)
    old_account = insert_document(created_at=OLD, owner_id=uuid4(), owner_is_anonymous=False)
    old_demo = insert_document(created_at=OLD, is_demo=True)
    ids = [old_guest, recent_guest, old_account, old_demo]

    UPLOAD_DIRECTORY.mkdir(exist_ok=True)
    guest_file = UPLOAD_DIRECTORY / f"{old_guest}.pdf"
    account_file = UPLOAD_DIRECTORY / f"{old_account}.pdf"
    guest_file.write_bytes(b"%PDF-guest")
    account_file.write_bytes(b"%PDF-account")

    try:
        deleted = delete_expired_guest_documents(hours=24)

        assert deleted >= 1
        assert existing(ids) == {recent_guest, old_account, old_demo}
        assert not guest_file.exists()
        assert account_file.exists()
    finally:
        account_file.unlink(missing_ok=True)
        guest_file.unlink(missing_ok=True)
        with get_connection() as connection, connection.cursor() as cursor:
            cursor.execute("DELETE FROM documents WHERE id = ANY(%s)", (ids,))
