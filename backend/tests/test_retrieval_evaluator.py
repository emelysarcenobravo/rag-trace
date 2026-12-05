import json
from unittest.mock import patch
from uuid import uuid4

import pytest

from app.services.retrieval_evaluator import (
    evaluate_retrieval,
    load_evaluation_dataset,
)


def test_load_evaluation_dataset(tmp_path):
    dataset = [
        {
            "question": "What is RAG?",
            "document_id": str(uuid4()),
            "relevant_chunk_ids": ["chunk-1"],
        }
    ]

    dataset_file = tmp_path / "evaluation.json"
    dataset_file.write_text(json.dumps(dataset), encoding="utf-8")

    result = load_evaluation_dataset(dataset_file)

    assert result == dataset


def test_evaluate_retrieval():
    document_id = str(uuid4())

    dataset = [
        {
            "question": "What is RAG?",
            "document_id": document_id,
            "relevant_chunk_ids": ["chunk-1", "chunk-2"],
        }
    ]

    mock_results = [
        {"chunk_id": "chunk-1"},
        {"chunk_id": "chunk-3"},
        {"chunk_id": "chunk-2"},
    ]

    with patch(
        "app.services.retrieval_evaluator.search_documents",
        return_value=mock_results,
    ) as mock_search:
        result = evaluate_retrieval(dataset, k=3)

    mock_search.assert_called_once_with(
        query="What is RAG?",
        top_k=3,
        document_id=__import__("uuid").UUID(document_id),
        visible_to=None,
    )

    assert result["total_questions"] == 1
    assert result["average_precision_at_k"] == pytest.approx(2 / 3)
    assert result["average_recall_at_k"] == 1.0


def test_evaluate_retrieval_invalid_k():
    with pytest.raises(ValueError, match="k must be greater than zero"):
        evaluate_retrieval([], k=0)


def test_evaluate_retrieval_empty_dataset():
    with pytest.raises(
        ValueError,
        match="Evaluation dataset cannot be empty",
    ):
        evaluate_retrieval([])