from datetime import datetime
from typing import Annotated, Literal
from urllib.parse import quote
from uuid import UUID, uuid4

import psycopg
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from pydantic import BaseModel

from app.core.auth import CurrentUser, get_current_user
from app.db.database import get_connection
from app.services import pdf_storage, usage_limits
from app.services.document_access import VISIBLE_TO_USER_SQL, get_visible_document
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


@router.post("/upload", status_code=201)
async def upload_document(
    file: Annotated[UploadFile, File()],
    user: Annotated[CurrentUser, Depends(get_current_user)],
):
    """
    Upload a PDF, extract its text, and ingest its content.
    The document belongs to the signed-in user and is private to them.
    Accounts keep the PDF itself (in Supabase Storage); guests don't.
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

    # Accounts keep their PDF; guests' PDFs aren't kept (only the text, which
    # cleanup deletes after GUEST_DOCUMENT_HOURS).
    stored_name = None
    storage_path = None
    if not user.is_anonymous:
        stored_name = pdf_storage.object_name(user.id, document_id)
        try:
            pdf_storage.save_pdf(user, stored_name, pdf_bytes)
        except pdf_storage.PdfStorageError:
            raise HTTPException(
                status_code=503,
                detail="Unable to save your PDF. Please try again.",
            ) from None
        storage_path = pdf_storage.storage_path_for(stored_name)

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
        if stored_name:
            pdf_storage.delete_pdf(user, stored_name)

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
    # True when the PDF itself was kept and can be downloaded (accounts' uploads
    # and the samples; guests' PDFs aren't kept).
    has_pdf: bool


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
                    documents.is_demo,
                    documents.storage_path IS NOT NULL AS has_pdf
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
            has_pdf=has_pdf,
        )
        for document_id, filename, status, created_at, chunk_count, is_demo, has_pdf in rows
    ]


def attachment_header(filename: str) -> str:
    """
    Content-Disposition for a download, safe for any filename: a plain ASCII
    fallback plus the exact UTF-8 name (RFC 6266), so quotes, line breaks, or
    non-English characters can't break the header.
    """
    fallback = "".join(
        character if character.isascii() and character.isprintable() and character not in '"\\'
        else "_"
        for character in filename
    )
    return f'attachment; filename="{fallback}"; filename*=UTF-8\'\'{quote(filename, safe="")}'


@router.get(
    "/{document_id}/file",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}}},
)
def download_document(
    document_id: UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
):
    """
    Download a document's PDF: the user's own uploads (accounts only) and the
    sample documents. Someone else's document looks exactly like a missing one.
    """
    try:
        document = get_visible_document(document_id, user.id)
    except psycopg.Error:
        raise HTTPException(status_code=503, detail="Unable to retrieve the document.") from None
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")

    try:
        pdf_bytes = pdf_storage.read_pdf(
            user,
            pdf_storage.StoredDocument(storage_path=document.storage_path, is_demo=document.is_demo),
        )
    except pdf_storage.PdfStorageError:
        raise HTTPException(
            status_code=503,
            detail="Unable to download the PDF right now. Please try again.",
        ) from None
    if pdf_bytes is None:
        raise HTTPException(
            status_code=404,
            detail="The PDF for this document isn't available. Guest uploads don't keep their PDF.",
        )

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": attachment_header(document.filename),
            # Private to this user: never stored by shared caches.
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
