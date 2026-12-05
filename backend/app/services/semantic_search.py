
from uuid import UUID

from pgvector import Vector
from pgvector.psycopg import register_vector

from app.db.database import get_connection
from app.services.document_access import VISIBLE_TO_USER_SQL
from app.services.embeddings import generate_embeddings


def search_documents(
    query: str,
    top_k: int = 5,
    document_id: UUID | None = None,
    *,
    visible_to: UUID | None,
) -> list[dict]:
    """
    Retrieve the most relevant document chunks for a user's query.

    Results are ranked by cosine similarity.

    `visible_to` is required on purpose: pass the user's id to search only
    their documents and the demo documents. None searches every document and
    is only for offline developer tools (retrieval evaluation), never for API
    requests.
    """
    if not query or not query.strip():
        raise ValueError("Search query cannot be empty.")

    if top_k <= 0:
        raise ValueError("top_k must be greater than zero.")

    query_embedding = generate_embeddings([query])[0]

    sql = """
        SELECT
            document_chunks.id,
            document_chunks.document_id,
            documents.filename,
            document_chunks.content,
            document_chunks.page_number,
            document_chunks.chunk_index,
            1 - (document_chunks.embedding <=> %s) AS similarity
        FROM document_chunks
        JOIN documents
            ON document_chunks.document_id = documents.id
        WHERE document_chunks.embedding IS NOT NULL
    """

    parameters = [Vector(query_embedding)]

    if visible_to is not None:
        sql += f" AND {VISIBLE_TO_USER_SQL}"
        parameters.append(visible_to)

    if document_id is not None:
        sql += " AND document_chunks.document_id = %s"
        parameters.append(document_id)

    sql += """
        ORDER BY document_chunks.embedding <=> %s ASC
        LIMIT %s
    """

    parameters.extend([Vector(query_embedding), top_k])

    with get_connection() as connection:
        register_vector(connection)

        with connection.cursor() as cursor:
            cursor.execute(sql, parameters)
            rows = cursor.fetchall()

    return [
        {
            "chunk_id": str(row[0]),
            "document_id": str(row[1]),
            "filename": row[2],
            "content": row[3],
            "page_number": row[4],
            "chunk_index": row[5],
            "similarity": float(row[6]),
        }
        for row in rows
    ]