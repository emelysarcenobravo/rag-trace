
from unittest.mock import patch
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import usage_limits
from app.services.document_processor import PDFProcessingError
from tests.conftest import TEST_USER

client = TestClient(app)


@pytest.fixture(autouse=True)
def no_usage_limits():
    """Upload limits have their own tests; keep these tests off the database."""
    with patch("app.api.routes.documents.usage_limits.check_and_record") as check:
        yield check


@pytest.fixture(autouse=True)
def pdf_storage_calls():
    """Keep uploads away from Supabase Storage; storage has its own tests."""
    with (
        patch("app.api.routes.documents.pdf_storage.save_pdf") as save,
        patch("app.api.routes.documents.pdf_storage.delete_pdf") as delete,
    ):
        yield {"save": save, "delete": delete}


def test_upload_document_success():
    document_id = uuid4()

    with (
        patch("app.api.routes.documents.extract_pages") as mock_extract,
        patch("app.api.routes.documents.get_connection") as mock_db,
        patch(
            "app.api.routes.documents.ingest_document"
        ) as mock_ingest,
        patch(
            "app.api.routes.documents.update_document_status"
        ) as mock_status,
        patch("app.api.routes.documents.uuid4", return_value=document_id),
    ):
        mock_extract.return_value = [
            {"page_number": 1, "text": "Sample PDF content."}
        ]
        mock_ingest.return_value = {
            "document_id": str(document_id),
            "chunk_count": 1,
            "status": "completed",
        }

        response = client.post(
            "/documents/upload",
            files={
                "file": (
                    "sample.pdf",
                    b"%PDF-sample-content",
                    "application/pdf",
                )
            },
        )

    assert response.status_code == 201
    assert response.json()["status"] == "completed"
    assert response.json()["chunk_count"] == 1
    mock_ingest.assert_called_once()
    mock_status.assert_any_call(document_id, "processing")
    mock_status.assert_any_call(document_id, "completed")

    # The new document belongs to the signed-in user.
    cursor = mock_db.return_value.__enter__.return_value.cursor.return_value.__enter__.return_value
    sql, parameters = cursor.execute.call_args.args
    assert "owner_id" in sql
    assert parameters[-2] == TEST_USER.id
    # TEST_USER is an account, so the upload isn't a guest upload.
    assert parameters[-1] is False


def test_upload_document_rejects_non_pdf():
    response = client.post(
        "/documents/upload",
        files={
            "file": (
                "sample.txt",
                b"Not a PDF",
                "text/plain",
            )
        },
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Only PDF files are supported."


def test_upload_document_rejects_invalid_pdf():
    with patch(
        "app.api.routes.documents.extract_pages",
        side_effect=PDFProcessingError("Invalid PDF content."),
    ):
        response = client.post(
            "/documents/upload",
            files={
                "file": (
                    "sample.pdf",
                    b"%PDF-invalid-content",
                    "application/pdf",
                )
            },
        )

    assert response.status_code == 400

def test_upload_document_ingestion_failure():
    document_id = uuid4()

    with (
        patch("app.api.routes.documents.extract_pages") as mock_extract,
        patch("app.api.routes.documents.get_connection") as mock_db,
        patch(
            "app.api.routes.documents.ingest_document",
            side_effect=RuntimeError("Embedding generation failed"),
        ),
        patch(
            "app.api.routes.documents.update_document_status"
        ) as mock_status,
        patch("app.api.routes.documents.uuid4", return_value=document_id),
    ):
        mock_extract.return_value = [
            {"page_number": 1, "text": "Sample PDF content."}
        ]

        response = client.post(
            "/documents/upload",
            files={
                "file": (
                    "sample.pdf",
                    b"%PDF-sample-content",
                    "application/pdf",
                )
            },
        )

    assert response.status_code == 500
    assert response.json()["detail"] == (
        "Document ingestion failed. Please try again."
    )

    mock_status.assert_any_call(document_id, "processing")
    mock_status.assert_any_call(document_id, "failed")

    execute_mock = (
        mock_db.return_value
        .__enter__.return_value
        .cursor.return_value
        .__enter__.return_value
        .execute
    )

    assert execute_mock.call_count == 2
    assert "DELETE FROM document_chunks" in execute_mock.call_args_list[1].args[0]


def test_upload_over_the_daily_limit_returns_429_before_processing(no_usage_limits):
    no_usage_limits.side_effect = usage_limits.LimitExceeded(
        "You've reached the limit of 5 uploads per day. Please try again tomorrow.",
        retry_after_seconds=86400,
    )
    with (
        patch("app.api.routes.documents.extract_pages", return_value=[{"page_number": 1, "text": "Hi."}]),
        patch("app.api.routes.documents.ingest_document") as ingest,
    ):
        response = client.post(
            "/documents/upload",
            files={"file": ("sample.pdf", b"%PDF-sample", "application/pdf")},
        )

    assert response.status_code == 429
    assert response.headers["retry-after"] == "86400"
    assert "5 uploads per day" in response.json()["detail"]
    ingest.assert_not_called()


def test_guest_uploads_are_marked_for_cleanup():
    from app.core.auth import CurrentUser, get_current_user

    guest = CurrentUser(id=uuid4(), is_anonymous=True)
    app.dependency_overrides[get_current_user] = lambda: guest
    with (
        patch("app.api.routes.documents.extract_pages", return_value=[{"page_number": 1, "text": "Hi."}]),
        patch("app.api.routes.documents.get_connection") as mock_db,
        patch("app.api.routes.documents.ingest_document", return_value={"chunk_count": 1}),
        patch("app.api.routes.documents.update_document_status"),
    ):
        response = client.post(
            "/documents/upload",
            files={"file": ("sample.pdf", b"%PDF-sample", "application/pdf")},
        )

    assert response.status_code == 201
    cursor = mock_db.return_value.__enter__.return_value.cursor.return_value.__enter__.return_value
    _sql, parameters = cursor.execute.call_args.args
    assert parameters[-2:] == (guest.id, True)


def upload_sample():
    return client.post(
        "/documents/upload",
        files={"file": ("sample.pdf", b"%PDF-sample", "application/pdf")},
    )


def inserted_parameters(mock_db):
    cursor = mock_db.return_value.__enter__.return_value.cursor.return_value.__enter__.return_value
    return cursor.execute.call_args_list[0].args[1]


def test_account_uploads_keep_their_pdf_in_the_users_storage_folder(pdf_storage_calls):
    document_id = uuid4()
    with (
        patch("app.api.routes.documents.extract_pages", return_value=[{"page_number": 1, "text": "Hi."}]),
        patch("app.api.routes.documents.get_connection") as mock_db,
        patch("app.api.routes.documents.ingest_document", return_value={"chunk_count": 1}),
        patch("app.api.routes.documents.update_document_status"),
        patch("app.api.routes.documents.uuid4", return_value=document_id),
    ):
        response = upload_sample()

    assert response.status_code == 201
    user, name, pdf_bytes = pdf_storage_calls["save"].call_args.args
    assert user == TEST_USER
    assert name == f"{TEST_USER.id}/{document_id}.pdf"
    assert pdf_bytes == b"%PDF-sample"
    # The database records where the PDF is kept.
    assert inserted_parameters(mock_db)[3] == f"supabase://documents/{TEST_USER.id}/{document_id}.pdf"


def test_guest_uploads_do_not_keep_their_pdf(pdf_storage_calls):
    from app.core.auth import CurrentUser, get_current_user

    app.dependency_overrides[get_current_user] = lambda: CurrentUser(id=uuid4(), is_anonymous=True)
    with (
        patch("app.api.routes.documents.extract_pages", return_value=[{"page_number": 1, "text": "Hi."}]),
        patch("app.api.routes.documents.get_connection") as mock_db,
        patch("app.api.routes.documents.ingest_document", return_value={"chunk_count": 1}),
        patch("app.api.routes.documents.update_document_status"),
    ):
        response = upload_sample()

    assert response.status_code == 201
    pdf_storage_calls["save"].assert_not_called()
    assert inserted_parameters(mock_db)[3] is None


def test_upload_fails_cleanly_when_the_pdf_cannot_be_stored(pdf_storage_calls):
    from app.services.pdf_storage import PdfStorageError

    pdf_storage_calls["save"].side_effect = PdfStorageError("Storage is down.")
    with (
        patch("app.api.routes.documents.extract_pages", return_value=[{"page_number": 1, "text": "Hi."}]),
        patch("app.api.routes.documents.get_connection") as mock_db,
        patch("app.api.routes.documents.ingest_document") as ingest,
    ):
        response = upload_sample()

    assert response.status_code == 503
    assert response.json()["detail"] == "Unable to save your PDF. Please try again."
    # Nothing is saved in the database, and nothing is processed.
    mock_db.assert_not_called()
    ingest.assert_not_called()


def test_stored_pdf_is_removed_when_the_database_insert_fails(pdf_storage_calls):
    import psycopg

    document_id = uuid4()
    with (
        patch("app.api.routes.documents.extract_pages", return_value=[{"page_number": 1, "text": "Hi."}]),
        patch("app.api.routes.documents.get_connection", side_effect=psycopg.OperationalError()),
        patch("app.api.routes.documents.uuid4", return_value=document_id),
    ):
        response = upload_sample()

    assert response.status_code == 503
    pdf_storage_calls["delete"].assert_called_once_with(TEST_USER, f"{TEST_USER.id}/{document_id}.pdf")
