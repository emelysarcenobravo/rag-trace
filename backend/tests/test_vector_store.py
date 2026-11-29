
from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest

from app.services.vector_store import (
    EMBEDDING_DIMENSION,
    store_document_chunks,
)


@pytest.fixture
def sample_chunks():
    return [
        {
            "chunk_index": 0,
            "page_number": 1,
            "content": "RagTrace is an AI-powered research assistant.",
        },
        {
            "chunk_index": 1,
            "page_number": 2,
            "content": "RagTrace uses semantic search.",
        },
    ]


@pytest.fixture
def sample_embeddings():
    return [
        [0.1] * EMBEDDING_DIMENSION,
        [0.2] * EMBEDDING_DIMENSION,
    ]


@patch("app.services.vector_store.register_vector")
@patch("app.services.vector_store.get_connection")
def test_store_document_chunks(
    mock_get_connection,
    mock_register_vector,
    sample_chunks,
    sample_embeddings,
):
    mock_connection = MagicMock()
    mock_cursor = MagicMock()

    mock_get_connection.return_value.__enter__.return_value = mock_connection
    mock_connection.cursor.return_value.__enter__.return_value = mock_cursor

    document_id = uuid4()

    result = store_document_chunks(
        document_id,
        sample_chunks,
        sample_embeddings,
    )

    assert result == 2
    mock_register_vector.assert_called_once_with(mock_connection)
    mock_cursor.executemany.assert_called_once()


def test_store_document_chunks_returns_zero_for_empty_input():
    result = store_document_chunks(uuid4(), [], [])

    assert result == 0


def test_store_document_chunks_rejects_mismatched_inputs(
    sample_chunks,
    sample_embeddings,
):
    with pytest.raises(ValueError, match="number of chunks"):
        store_document_chunks(
            uuid4(),
            sample_chunks,
            sample_embeddings[:1],
        )


def test_store_document_chunks_rejects_invalid_embedding(
    sample_chunks,
    sample_embeddings,
):
    invalid_embeddings = sample_embeddings.copy()
    invalid_embeddings[0] = [0.1] * 100

    with pytest.raises(ValueError, match="384 values"):
        store_document_chunks(
            uuid4(),
            sample_chunks,
            invalid_embeddings,
        )


def test_store_document_chunks_rejects_empty_content(
    sample_embeddings,
):
    chunks = [
        {
            "chunk_index": 0,
            "page_number": 1,
            "content": "   ",
        },
        {
            "chunk_index": 1,
            "page_number": 2,
            "content": "Valid content.",
        },
    ]

    with pytest.raises(ValueError, match="content cannot be empty"):
        store_document_chunks(
            uuid4(),
            chunks,
            sample_embeddings,
        )