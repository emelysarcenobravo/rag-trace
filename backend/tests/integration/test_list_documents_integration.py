from datetime import UTC, datetime, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient

from app.db.database import get_connection
from app.main import app
from tests.conftest import TEST_USER

client = TestClient(app)


def test_list_documents_with_postgres():
    older_id = uuid4()
    newer_id = uuid4()
    # Far in the future, so these documents sort before any other test data.
    newer_created_at = datetime(2999, 1, 2, tzinfo=UTC)
    older_created_at = newer_created_at - timedelta(days=1)

    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO documents (
                id, filename, file_type, storage_path, status, created_at, owner_id
            )
            VALUES
                (%s, %s, 'application/pdf', NULL, 'completed', %s, %s),
                (%s, %s, 'application/pdf', NULL, 'failed', %s, %s)
            """,
            (
                newer_id,
                "integration_list_newer.pdf",
                newer_created_at,
                TEST_USER.id,
                older_id,
                "integration_list_older.pdf",
                older_created_at,
                TEST_USER.id,
            ),
        )

        # Two chunks for the completed document; none for the failed one.
        cursor.execute(
            """
            INSERT INTO document_chunks (document_id, content, chunk_index)
            VALUES (%s, 'First chunk.', 0), (%s, 'Second chunk.', 1)
            """,
            (newer_id, newer_id),
        )

    try:
        response = client.get("/documents")

        assert response.status_code == 200

        documents = response.json()
        ids = [document["id"] for document in documents]

        assert ids.index(str(newer_id)) < ids.index(str(older_id))

        newer = documents[ids.index(str(newer_id))]
        older = documents[ids.index(str(older_id))]

        assert newer["filename"] == "integration_list_newer.pdf"
        assert newer["status"] == "completed"
        assert newer["chunk_count"] == 2
        assert older["status"] == "failed"
        assert older["chunk_count"] == 0

    finally:
        # The foreign key cascade removes the chunks too.
        with get_connection() as connection, connection.cursor() as cursor:
            cursor.execute(
                "DELETE FROM documents WHERE id = ANY(%s)",
                ([newer_id, older_id],),
            )
