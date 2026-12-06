from datetime import UTC, datetime
from unittest.mock import patch
from uuid import uuid4

import psycopg
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def mock_cursor(mock_db):
    """
    Return the cursor used inside
    `with get_connection() as connection, connection.cursor() as cursor`.
    """
    return (
        mock_db.return_value
        .__enter__.return_value
        .cursor.return_value
        .__enter__.return_value
    )


def test_list_documents_returns_documents():
    completed_id = uuid4()
    failed_id = uuid4()

    with patch("app.api.routes.documents.get_connection") as mock_db:
        mock_cursor(mock_db).fetchall.return_value = [
            (
                completed_id,
                "report.pdf",
                "completed",
                datetime(2026, 12, 3, 12, 0, tzinfo=UTC),
                12,
                False,
                True,
            ),
            (
                failed_id,
                "scan.pdf",
                "failed",
                datetime(2026, 12, 1, 9, 30, tzinfo=UTC),
                0,
                True,
                False,
            ),
        ]

        response = client.get("/documents")

    assert response.status_code == 200
    assert response.json() == [
        {
            "id": str(completed_id),
            "filename": "report.pdf",
            "status": "completed",
            "created_at": "2026-12-03T12:00:00Z",
            "chunk_count": 12,
            "is_demo": False,
            "has_pdf": True,
        },
        {
            "id": str(failed_id),
            "filename": "scan.pdf",
            "status": "failed",
            "created_at": "2026-12-01T09:30:00Z",
            "chunk_count": 0,
            "is_demo": True,
            "has_pdf": False,
        },
    ]


def test_list_documents_returns_empty_list():
    with patch("app.api.routes.documents.get_connection") as mock_db:
        mock_cursor(mock_db).fetchall.return_value = []

        response = client.get("/documents")

    assert response.status_code == 200
    assert response.json() == []


def test_list_documents_allows_missing_created_at():
    document_id = uuid4()

    with patch("app.api.routes.documents.get_connection") as mock_db:
        mock_cursor(mock_db).fetchall.return_value = [
            (document_id, "old.pdf", "uploaded", None, 0, False, False),
        ]

        response = client.get("/documents")

    assert response.status_code == 200
    assert response.json()[0]["created_at"] is None


def test_list_documents_counts_chunks_and_orders_newest_first():
    with patch("app.api.routes.documents.get_connection") as mock_db:
        cursor = mock_cursor(mock_db)
        cursor.fetchall.return_value = []

        client.get("/documents")

    query = cursor.execute.call_args.args[0]
    assert "COUNT(document_chunks.id)" in query
    assert "LEFT JOIN document_chunks" in query
    assert "ORDER BY documents.created_at DESC" in query


def test_list_documents_handles_database_error():
    with patch(
        "app.api.routes.documents.get_connection",
        side_effect=psycopg.OperationalError("connection refused"),
    ):
        response = client.get("/documents")

    assert response.status_code == 503
    assert response.json()["detail"] == "Unable to retrieve documents."
