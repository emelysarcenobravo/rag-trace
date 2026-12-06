from unittest.mock import patch
from uuid import uuid4

import psycopg
from fastapi.testclient import TestClient

from app.main import app
from app.services.document_access import VisibleDocument
from app.services.pdf_storage import PdfStorageError, StoredDocument
from tests.conftest import TEST_USER

client = TestClient(app)

PDF = b"%PDF-1.7 test file"


def download(document: VisibleDocument | None, pdf: bytes | None = PDF, **read_options):
    document_id = uuid4()
    with (
        patch("app.api.routes.documents.get_visible_document", return_value=document) as lookup,
        patch("app.api.routes.documents.pdf_storage.read_pdf", return_value=pdf, **read_options) as read,
    ):
        response = client.get(f"/documents/{document_id}/file")
    return response, lookup, read, document_id


def test_downloads_the_users_own_pdf_with_safe_headers():
    document = VisibleDocument(
        filename="report.pdf",
        is_demo=False,
        storage_path=f"supabase://documents/{TEST_USER.id}/x.pdf",
    )
    response, lookup, read, document_id = download(document)

    assert response.status_code == 200
    assert response.content == PDF
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["content-disposition"].startswith('attachment; filename="report.pdf"')
    assert response.headers["cache-control"] == "private, no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    # Visibility is checked for the signed-in user, and the file is read as them.
    lookup.assert_called_once_with(document_id, TEST_USER.id)
    read.assert_called_once_with(TEST_USER, StoredDocument(storage_path=document.storage_path, is_demo=False))


def test_unusual_filenames_cannot_break_the_download_header():
    document = VisibleDocument(filename='Café "notes"\r\nX-Evil: 1.pdf', is_demo=False, storage_path="p")
    response, *_ = download(document)

    disposition = response.headers["content-disposition"]
    assert "\r" not in disposition and "\n" not in disposition
    assert 'filename="Caf_ _notes___X-Evil: 1.pdf"' in disposition
    assert "filename*=UTF-8''Caf%C3%A9%20%22notes%22%0D%0AX-Evil%3A%201.pdf" in disposition
    assert "x-evil" not in response.headers


def test_someone_elses_or_a_missing_document_is_not_found():
    response, _lookup, read, _ = download(None)

    assert response.status_code == 404
    assert response.json()["detail"] == "Document not found."
    read.assert_not_called()


def test_a_document_without_a_kept_pdf_explains_why():
    document = VisibleDocument(filename="guest.pdf", is_demo=False, storage_path=None)
    response, *_ = download(document, pdf=None)

    assert response.status_code == 404
    assert "Guest uploads don't keep their PDF" in response.json()["detail"]


def test_storage_failures_are_a_503():
    document = VisibleDocument(filename="report.pdf", is_demo=False, storage_path="p")
    response, *_ = download(document, pdf=None, side_effect=PdfStorageError("down"))

    assert response.status_code == 503
    assert response.json()["detail"] == "Unable to download the PDF right now. Please try again."


def test_database_failures_are_a_503():
    with patch(
        "app.api.routes.documents.get_visible_document",
        side_effect=psycopg.OperationalError(),
    ):
        response = client.get(f"/documents/{uuid4()}/file")

    assert response.status_code == 503


def test_invalid_document_ids_are_rejected():
    assert client.get("/documents/not-a-uuid/file").status_code == 422
