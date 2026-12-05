from uuid import uuid4

from app.db.database import get_connection
from app.services.document_ingestion import (
    ingest_document,
    update_document_status,
)
from tests.conftest import TEST_USER


def test_document_ingestion_pipeline_with_postgres():
    document_id = uuid4()

    # Create a temporary document record.
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO documents (
                id,
                filename,
                file_type,
                storage_path,
                owner_id
            )
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                document_id,
                "integration_test.pdf",
                "application/pdf",
                f"uploads/{document_id}.pdf",
                TEST_USER.id,
            ),
        )

    # Use enough text to generate multiple chunks.
    pages = [
        {
            "page_number": 1,
            "text": (
                "RagTrace stores document text as searchable chunks "
                "for semantic retrieval. "
            ) * 100,
        }
    ]

    try:
        update_document_status(document_id, "processing")

        result = ingest_document(
            document_id=document_id,
            pages=pages,
        )

        update_document_status(document_id, "completed")

        # Verify the chunks and embeddings in PostgreSQL.
        with get_connection() as connection, connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    COUNT(*),
                    MIN(vector_dims(embedding))
                FROM document_chunks
                WHERE document_id = %s
                """,
                (document_id,),
            )

            stored_count, embedding_dimensions = cursor.fetchone()

            cursor.execute(
                """
                SELECT status
                FROM documents
                WHERE id = %s
                """,
                (document_id,),
            )

            document_status = cursor.fetchone()[0]

        assert result["document_id"] == str(document_id)
        assert result["chunk_count"] > 0
        assert stored_count == result["chunk_count"]
        assert embedding_dimensions == 384
        assert document_status == "completed"

    finally:
        # Delete the document and its chunks after the test.
        # The foreign key cascade removes associated chunks.
        with get_connection() as connection, connection.cursor() as cursor:
            cursor.execute(
                "DELETE FROM documents WHERE id = %s",
                (document_id,),
            )