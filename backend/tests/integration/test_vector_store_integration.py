from uuid import uuid4

from app.db.database import get_connection
from app.services.embeddings import generate_embeddings
from app.services.vector_store import store_document_chunks
from tests.conftest import TEST_USER


def test_store_document_chunks_with_postgres():
    document_id = uuid4()

    chunks = [
        {
            "chunk_index": 0,
            "page_number": 1,
            "content": "RagTrace stores document embeddings in PostgreSQL.",
        },
        {
            "chunk_index": 1,
            "page_number": 2,
            "content": "Vector storage enables semantic document retrieval.",
        },
    ]

    try:
        # Create a temporary document.
        with get_connection() as connection, connection.cursor() as cursor:
            cursor.execute(
                """
                    INSERT INTO documents (id, filename, file_type, owner_id)
                    VALUES (%s, %s, %s, %s)
                    """,
                (
                    document_id,
                    "vector-storage-test.pdf",
                    "application/pdf",
                    TEST_USER.id,
                ),
            )

        # Generate actual embeddings.
        texts = [chunk["content"] for chunk in chunks]
        embeddings = generate_embeddings(texts)

        # Store chunks and vectors.
        stored_count = store_document_chunks(
            document_id,
            chunks,
            embeddings,
        )

        assert stored_count == 2

        # Verify records in PostgreSQL.
        with get_connection() as connection, connection.cursor() as cursor:
            cursor.execute(
                """
                    SELECT content, page_number, chunk_index,
                           vector_dims(embedding)
                    FROM document_chunks
                    WHERE document_id = %s
                    ORDER BY chunk_index
                    """,
                (document_id,),
            )

            results = cursor.fetchall()

        assert len(results) == 2
        assert results[0][0] == chunks[0]["content"]
        assert results[0][1] == 1
        assert results[0][2] == 0
        assert results[0][3] == 384

        assert results[1][0] == chunks[1]["content"]
        assert results[1][1] == 2
        assert results[1][2] == 1
        assert results[1][3] == 384

    finally:
        # Delete the temporary document and associated chunks.
         with get_connection() as connection, connection.cursor() as cursor:
             cursor.execute(
                 "DELETE FROM documents WHERE id = %s",
                 (document_id,),
             )