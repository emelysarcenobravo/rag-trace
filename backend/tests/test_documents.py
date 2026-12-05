
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

from app.main import app
from app.services.document_processor import PDFProcessingError
from tests.conftest import TEST_USER

client = TestClient(app)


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
    assert parameters[-1] == TEST_USER.id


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