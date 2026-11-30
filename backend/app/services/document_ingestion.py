
from uuid import UUID

from app.db.database import get_connection
from app.services.chunking import chunk_pages
from app.services.embeddings import generate_embeddings
from app.services.vector_store import store_document_chunks


def ingest_document(
    document_id: UUID,
    pages: list[dict],
) -> dict:
    """
    Process an uploaded document by chunking its pages,
    generating embeddings, and storing the resulting vectors.
    """
    chunks = chunk_pages(pages)

    if not chunks:
        raise ValueError("No text chunks could be generated from the document.")

    texts = [chunk["content"] for chunk in chunks]
    embeddings = generate_embeddings(texts)

    stored_chunks = store_document_chunks(
        document_id=document_id,
        chunks=chunks,
        embeddings=embeddings,
    )

    if stored_chunks != len(chunks):
        raise RuntimeError("Not all document chunks were stored successfully.")

    return {
        "document_id": str(document_id),
        "chunk_count": stored_chunks,
        "status": "completed",
    }


def update_document_status(
    document_id: UUID,
    status: str,
) -> None:
    """
    Update the processing status of a document.
    """
    allowed_statuses = {"uploaded", "processing", "completed", "failed"}

    if status not in allowed_statuses:
        raise ValueError(f"Invalid document status: {status}")

    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE documents
            SET status = %s
            WHERE id = %s
            """,
            (status, document_id),
        )