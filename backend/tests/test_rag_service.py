from unittest.mock import patch
from uuid import uuid4

import pytest

from app.services.rag_service import answer_question

# The user whose documents are searched (search itself is mocked here).
VIEWER = uuid4()


def test_answer_question():
    document_id = str(uuid4())
    chunk_id = str(uuid4())

    mock_results = [
        {
            "chunk_id": chunk_id,
            "document_id": document_id,
            "filename": "research.pdf",
            "content": "RagTrace uses semantic retrieval.",
            "page_number": 3,
            "chunk_index": 0,
            "similarity": 0.95,
        }
    ]

    with (
        patch(
            "app.services.rag_service.search_documents",
            return_value=mock_results,
        ) as mock_search,
        patch(
            "app.services.rag_service.generate_answer",
            return_value={
                "answer": "RagTrace uses semantic retrieval. [1]",
                "citations": [1],
            },
        ) as mock_generate,
    ):
        result = answer_question("What retrieval method does RagTrace use?", visible_to=VIEWER)

    assert result["answer"] == (
        "RagTrace uses semantic retrieval. [1]"
    )

    assert len(result["citations"]) == 1
    assert result["citations"][0]["source"] == 1
    assert result["citations"][0]["chunk_id"] == chunk_id
    assert result["citations"][0]["document_id"] == document_id
    assert result["citations"][0]["filename"] == "research.pdf"
    assert result["citations"][0]["page_number"] == 3
    assert result["citations"][0]["quote"] == (
        "RagTrace uses semantic retrieval."
    )

    assert len(result["sources"]) == 1
    assert result["sources"][0]["filename"] == "research.pdf"
    assert result["sources"][0]["page_number"] == 3
    assert result["sources"][0]["chunk_id"] == chunk_id
    assert result["sources"][0]["similarity"] == 0.95
    assert result["sources"][0]["excerpt"] == (
        "RagTrace uses semantic retrieval."
    )

    mock_search.assert_called_once()
    mock_generate.assert_called_once()

    context = mock_generate.call_args.kwargs["context"]

    assert "research.pdf" in context
    assert "Page: 3" in context
    assert "RagTrace uses semantic retrieval." in context


def test_answer_question_no_results():
    with (
        patch(
            "app.services.rag_service.search_documents",
            return_value=[],
        ),
        patch(
            "app.services.rag_service.generate_answer",
        ) as mock_generate,
    ):
        result = answer_question("What is in the document?", visible_to=VIEWER)

    assert result["answer"] == (
        "I couldn't find relevant information "
        "in the available documents."
    )
    assert result["citations"] == []
    assert result["sources"] == []

    mock_generate.assert_not_called()


def test_answer_question_empty_query():
    with pytest.raises(ValueError, match="Question cannot be empty"):
        answer_question("", visible_to=VIEWER)


def test_answer_question_whitespace_query():
    with pytest.raises(ValueError, match="Question cannot be empty"):
        answer_question("   ", visible_to=VIEWER)


def test_answer_question_truncates_long_excerpts():
    long_content = "A" * 400

    mock_results = [
        {
            "chunk_id": str(uuid4()),
            "document_id": str(uuid4()),
            "filename": "research.pdf",
            "content": long_content,
            "page_number": 2,
            "chunk_index": 0,
            "similarity": 0.90,
        }
    ]

    with (
        patch(
            "app.services.rag_service.search_documents",
            return_value=mock_results,
        ),
        patch(
            "app.services.rag_service.generate_answer",
            return_value={
                "answer": "Test answer.",
                "citations": [],
            },
        ),
    ):
        result = answer_question("What does the document say?", visible_to=VIEWER)

    excerpt = result["sources"][0]["excerpt"]

    assert len(excerpt) == 303
    assert excerpt == ("A" * 300) + "..."
    # The full passage is returned alongside the shortened excerpt.
    assert result["sources"][0]["content"] == long_content


def test_answer_question_uses_configured_top_k():
    mock_results = []

    with (
        patch(
            "app.services.rag_service.get_retrieval_top_k",
            return_value=3,
        ) as mock_config,
        patch(
            "app.services.rag_service.search_documents",
            return_value=mock_results,
        ) as mock_search,
    ):
        answer_question("What is semantic retrieval?", visible_to=VIEWER)

    mock_config.assert_called_once()

    mock_search.assert_called_once_with(
        query="What is semantic retrieval?",
        top_k=3,
        document_id=None,
        visible_to=VIEWER,
    )


def test_answer_question_uses_explicit_top_k():
    with (
        patch(
            "app.services.rag_service.get_retrieval_top_k",
        ) as mock_config,
        patch(
            "app.services.rag_service.search_documents",
            return_value=[],
        ) as mock_search,
    ):
        answer_question(
            "What is semantic retrieval?",
            top_k=2,
            visible_to=VIEWER,
        )

    mock_config.assert_not_called()

    mock_search.assert_called_once_with(
        query="What is semantic retrieval?",
        top_k=2,
        document_id=None,
        visible_to=VIEWER,
    )


def test_answer_question_rejects_unknown_citation():
    mock_results = [
        {
            "chunk_id": str(uuid4()),
            "document_id": str(uuid4()),
            "filename": "research.pdf",
            "content": "RagTrace uses semantic retrieval.",
            "page_number": 3,
            "chunk_index": 0,
            "similarity": 0.95,
        }
    ]

    with (
        patch(
            "app.services.rag_service.search_documents",
            return_value=mock_results,
        ),
        patch(
            "app.services.rag_service.generate_answer",
            return_value={
                "answer": "RagTrace uses semantic retrieval. [2]",
                "citations": [2],
            },
        ),
        pytest.raises(
            ValueError,
            match="source that was not retrieved",
        ),
    ):
        answer_question("What retrieval method does RagTrace use?", visible_to=VIEWER)


def test_answer_question_searches_only_the_users_documents():
    with (
        patch("app.services.rag_service.search_documents", return_value=[]) as mock_search,
    ):
        answer_question("What is in my documents?", top_k=3, visible_to=VIEWER)

    assert mock_search.call_args.kwargs["visible_to"] == VIEWER
