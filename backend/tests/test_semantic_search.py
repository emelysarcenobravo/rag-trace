from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest

from app.services.semantic_search import search_documents

VIEWER = uuid4()


def test_search_documents():
    document_id = uuid4()
    chunk_id = uuid4()

    mock_row = (
        chunk_id,
        document_id,
        "research.pdf",
        "RagTrace uses semantic retrieval.",
        1,
        0,
        0.95,
    )

    mock_cursor = MagicMock()
    mock_cursor.fetchall.return_value = [mock_row]

    mock_connection = MagicMock()
    mock_connection.cursor.return_value.__enter__.return_value = mock_cursor

    with (
        patch(
            "app.services.semantic_search.generate_embeddings",
            return_value=[[0.1] * 384],
        ),
        patch(
            "app.services.semantic_search.get_connection",
        ) as mock_get_connection,
        patch(
            "app.services.semantic_search.register_vector",
        ),
    ):
        mock_get_connection.return_value.__enter__.return_value = (
            mock_connection
        )

        results = search_documents("What is semantic retrieval?", visible_to=VIEWER)

    assert len(results) == 1
    assert results[0]["filename"] == "research.pdf"
    assert results[0]["page_number"] == 1
    assert results[0]["similarity"] == 0.95
    assert results[0]["chunk_id"] == str(chunk_id)


def test_search_documents_empty_query():
    with pytest.raises(ValueError, match="Search query cannot be empty"):
        search_documents("", visible_to=None)


def test_search_documents_whitespace_query():
    with pytest.raises(ValueError, match="Search query cannot be empty"):
        search_documents("   ", visible_to=None)


def test_search_documents_invalid_top_k():
    with pytest.raises(ValueError, match="top_k must be greater than zero"):
        search_documents("What is RAG?", top_k=0, visible_to=None)


def test_search_documents_negative_top_k():
    with pytest.raises(ValueError, match="top_k must be greater than zero"):
        search_documents("What is RAG?", top_k=-1, visible_to=None)