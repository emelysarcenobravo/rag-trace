from uuid import UUID

from pgvector import Vector
from pgvector.psycopg import register_vector

from app.db.database import get_connection

EMBEDDING_DIMENSION = 384


def store_document_chunks(
    document_id: UUID,
    chunks: list[dict],
    embeddings: list[list[float]],
) -> int:
    """
    Store document chunks and their embeddings in PostgreSQL.
    """
    if len(chunks) != len(embeddings):
        raise ValueError(
            "The number of chunks must match the number of embeddings."
        )

    if not chunks:
        return 0

    records = []

    for chunk, embedding in zip(chunks, embeddings):
        if len(embedding) != EMBEDDING_DIMENSION:
            raise ValueError(
                f"Each embedding must contain {EMBEDDING_DIMENSION} values."
            )

        if not chunk.get("content", "").strip():
            raise ValueError("Chunk content cannot be empty.")

        records.append(
            (
                document_id,
                chunk["content"],
                Vector(embedding),
                chunk.get("page_number"),
                chunk["chunk_index"],
            )
        )

    with get_connection() as connection:
        register_vector(connection)

        with connection.cursor() as cursor:
            cursor.executemany(
                """
                INSERT INTO document_chunks (
                    document_id,
                    content,
                    embedding,
                    page_number,
                    chunk_index
                )
                VALUES (%s, %s, %s, %s, %s)
                """,
                records,
            )

    return len(records)