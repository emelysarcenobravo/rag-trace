
from unittest.mock import patch
from uuid import uuid4

import pytest

from app.services.document_ingestion import (
    ingest_document,
    update_document_status,
)


@pytest.fixture
def sample_pages():
    return [
        {
            "page_number": 1,
            "text": "This is sample text from page one.",
        },
        {
            "page_number": 2,
            "text": "This is sample text from page two.",
        },
    ]


@patch("app.services.document_ingestion.store_document_chunks")
@patch("app.services.document_ingestion.generate_embeddings")
@patch("app.services.document_ingestion.chunk_pages")
def test_ingest_document_success(
    mock_chunk_pages,
    mock_generate_embeddings,
    mock_store_document_chunks,
    sample_pages,
):
    document_id = uuid4()

    chunks = [
        {
            "chunk_index": 0,
            "page_number": 1,
            "content": "Sample chunk one",
            "token_count": 3,
        },
        {
            "chunk_index": 1,
            "page_number": 2,
            "content": "Sample chunk two",
            "token_count": 3,
        },
    ]

    embeddings = [[0.1] * 384, [0.2] * 384]

    mock_chunk_pages.return_value = chunks
    mock_generate_embeddings.return_value = embeddings
    mock_store_document_chunks.return_value = 2

    result = ingest_document(document_id, sample_pages)

    mock_chunk_pages.assert_called_once_with(sample_pages)
    mock_generate_embeddings.assert_called_once_with(
        ["Sample chunk one", "Sample chunk two"]
    )
    mock_store_document_chunks.assert_called_once_with(
        document_id=document_id,
        chunks=chunks,
        embeddings=embeddings,
    )

    assert result == {
        "document_id": str(document_id),
        "chunk_count": 2,
        "status": "completed",
    }


@patch("app.services.document_ingestion.chunk_pages")
def test_ingest_document_with_no_chunks(
    mock_chunk_pages,
    sample_pages,
):
    mock_chunk_pages.return_value = []

    with pytest.raises(
        ValueError,
        match="No text chunks could be generated",
    ):
        ingest_document(uuid4(), sample_pages)


@patch("app.services.document_ingestion.store_document_chunks")
@patch("app.services.document_ingestion.generate_embeddings")
@patch("app.services.document_ingestion.chunk_pages")
def test_ingest_document_storage_count_mismatch(
    mock_chunk_pages,
    mock_generate_embeddings,
    mock_store_document_chunks,
    sample_pages,
):
    mock_chunk_pages.return_value = [
        {
            "chunk_index": 0,
            "page_number": 1,
            "content": "Sample chunk",
            "token_count": 2,
        }
    ]
    mock_generate_embeddings.return_value = [[0.1] * 384]
    mock_store_document_chunks.return_value = 0

    with pytest.raises(
        RuntimeError,
        match="Not all document chunks were stored",
    ):
        ingest_document(uuid4(), sample_pages)


@patch("app.services.document_ingestion.get_connection")
def test_update_document_status(mock_get_connection):
    document_id = uuid4()

    update_document_status(document_id, "completed")

    mock_get_connection.assert_called_once()


def test_update_document_status_rejects_invalid_status():
    with pytest.raises(ValueError, match="Invalid document status"):
        update_document_status(uuid4(), "pending")