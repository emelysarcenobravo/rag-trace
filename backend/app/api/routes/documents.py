from datetime import datetime
from pathlib import Path
from typing import Annotated, Literal
from uuid import UUID, uuid4

import psycopg
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel

from app.core.auth import CurrentUser, get_current_user
from app.db.database import get_connection
from app.services import usage_limits
from app.services.document_access import VISIBLE_TO_USER_SQL
from app.services.document_ingestion import (
    ingest_document,
    update_document_status,
)
from app.services.document_processor import (
    PDFProcessingError,
    extract_pages,
)

router = APIRouter()

MAX_FILE_SIZE = 10 * 1024 * 1024

UPLOAD_DIRECTORY = Path(__file__).resolve().parents[3] / "uploads"


@router.post("/upload", status_code=201)
async def upload_document(
    file: Annotated[UploadFile, File()],
    user: Annotated[CurrentUser, Depends(get_current_user)],
):
    """
    Upload a PDF, extract its text, and ingest its content.
    The document belongs to the signed-in user and is private to them.
    """
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are supported.",
        )

    pdf_bytes = await file.read(MAX_FILE_SIZE + 1)

    if not pdf_bytes:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty.",
        )

    if len(pdf_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="PDF exceeds the 10 MB file size limit.",
        )

    if not pdf_bytes.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=400,
            detail="Invalid PDF file.",
        )

    try:
        pages = extract_pages(pdf_bytes)
    except PDFProcessingError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

    # Count the upload only once the file is known to be a readable PDF.
    try:
        usage_limits.check_and_record(user.id, "upload")
    except usage_limits.LimitExceeded as error:
        raise HTTPException(
            status_code=429,
            detail=error.message,
            headers={"Retry-After": str(error.retry_after_seconds)},
        ) from None
    except psycopg.Error:
        raise HTTPException(
            status_code=503,
            detail="Unable to save document metadata.",
        ) from None

    document_id = uuid4()
    UPLOAD_DIRECTORY.mkdir(parents=True, exist_ok=True)

    document_path = UPLOAD_DIRECTORY / f"{document_id}.pdf"
    storage_path = f"uploads/{document_id}.pdf"

    document_path.write_bytes(pdf_bytes)

    try:
        with get_connection() as connection, connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO documents (
                    id,
                    filename,
                    file_type,
                    storage_path,
                    owner_id,
                    owner_is_anonymous
                )
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (
                    document_id,
                    file.filename,
                    "application/pdf",
                    storage_path,
                    user.id,
                    # Guest uploads are deleted after GUEST_DOCUMENT_HOURS.
                    user.is_anonymous,
                ),
            )

    except psycopg.Error:
        document_path.unlink(missing_ok=True)

        raise HTTPException(
            status_code=503,
            detail="Unable to save document metadata.",
        ) from None

    try:
        update_document_status(document_id, "processing")

        ingestion_result = ingest_document(
            document_id=document_id,
            pages=pages,
        )

        update_document_status(document_id, "completed")

    except Exception:  # noqa: BLE001
        try:
            with get_connection() as connection, connection.cursor() as cursor:
                cursor.execute(
                    """
                    DELETE FROM document_chunks
                    WHERE document_id = %s
                    """,
                    (document_id,),
                )

            update_document_status(document_id, "failed")

        except psycopg.Error:
            pass

        raise HTTPException(
            status_code=500,
            detail="Document ingestion failed. Please try again.",
        ) from None

    extracted_characters = sum(
        len(page["text"]) for page in pages
    )

    return {
        "message": "Document uploaded and processed successfully.",
        "document_id": str(document_id),
        "filename": file.filename,
        "page_count": len(pages),
        "extracted_characters": extracted_characters,
        "chunk_count": ingestion_result["chunk_count"],
        "status": "completed",
    }


class DocumentSummary(BaseModel):
    """
    A document as listed in the document library.
    """

    id: UUID
    filename: str
    status: Literal["uploaded", "processing", "completed", "failed"]
    created_at: datetime | None
    chunk_count: int
    # True for the shared, public-domain sample documents (read-only).
    is_demo: bool


@router.get("", response_model=list[DocumentSummary])
def list_documents(
    user: Annotated[CurrentUser, Depends(get_current_user)],
):
    """
    List the documents the signed-in user may read (their own uploads and the
    demo documents), newest first, with their processing status and the
    number of stored chunks.
    """
    try:
        with get_connection() as connection, connection.cursor() as cursor:
            cursor.execute(
                f"""
                SELECT
                    documents.id,
                    documents.filename,
                    documents.status,
                    documents.created_at,
                    COUNT(document_chunks.id) AS chunk_count,
                    documents.is_demo
                FROM documents
                LEFT JOIN document_chunks
                    ON document_chunks.document_id = documents.id
                WHERE {VISIBLE_TO_USER_SQL}
                GROUP BY documents.id
                ORDER BY documents.created_at DESC NULLS LAST, documents.id
                """,
                (user.id,),
            )
            rows = cursor.fetchall()

    except psycopg.Error:
        raise HTTPException(
            status_code=503,
            detail="Unable to retrieve documents.",
        ) from None

    return [
        DocumentSummary(
            id=document_id,
            filename=filename,
            status=status,
            created_at=created_at,
            chunk_count=chunk_count,
            is_demo=is_demo,
        )
        for document_id, filename, status, created_at, chunk_count, is_demo in rows
    ]
