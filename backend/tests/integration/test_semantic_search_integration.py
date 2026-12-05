
from uuid import uuid4

from app.db.database import get_connection
from app.services.embeddings import generate_embeddings
from app.services.semantic_search import search_documents
from app.services.vector_store import store_document_chunks
from tests.conftest import TEST_USER


def test_semantic_search_with_postgres():
    document_id = uuid4()

    chunks = [
        {
            "chunk_index": 0,
            "page_number": 1,
            "content": (
                "RagTrace uses vector embeddings and cosine similarity "
                "to retrieve relevant passages from uploaded documents."
            ),
        },
        {
            "chunk_index": 1,
            "page_number": 2,
            "content": (
                "The application stores the original PDF filename "
                "and page number for every extracted passage."
            ),
        },
        {
            "chunk_index": 2,
            "page_number": 3,
            "content": (
                "PostgreSQL provides persistent storage for document "
                "metadata and application records."
            ),
        },
    ]

    try:
        # Create a temporary document record.
        with get_connection() as connection, connection.cursor() as cursor:
            cursor.execute(
                """
                    INSERT INTO documents (id, filename, file_type, owner_id)
                    VALUES (%s, %s, %s, %s)
                    """,
                (
                    document_id,
                    "semantic-retrieval-test.pdf",
                    "application/pdf",
                    TEST_USER.id,
                ),
            )

        # Generate real embeddings.
        texts = [chunk["content"] for chunk in chunks]
        embeddings = generate_embeddings(texts)

        # Store chunks and embeddings.
        stored_count = store_document_chunks(
            document_id,
            chunks,
            embeddings,
        )

        assert stored_count == 3

        # Search PostgreSQL using a natural-language question.
        results = search_documents(
            query="How does RagTrace find relevant information?",
            top_k=3,
            document_id=document_id,
            visible_to=TEST_USER.id,
        )

        # Verify retrieval.
        assert len(results) == 3
        assert results[0]["chunk_index"] == 0
        assert results[0]["filename"] == "semantic-retrieval-test.pdf"
        assert results[0]["page_number"] == 1
        assert results[0]["similarity"] > 0

    finally:
        # Delete the temporary document and its associated chunks.
        with get_connection() as connection, connection.cursor() as cursor:
            cursor.execute(
                "DELETE FROM documents WHERE id = %s",
                (document_id,),
            )