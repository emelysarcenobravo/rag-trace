import pytest

from app.services.retrieval_evaluation import (
    precision_at_k,
    recall_at_k,
)


def test_precision_at_k():
    retrieved_ids = ["A", "B", "C", "D", "E"]
    relevant_ids = {"A", "C", "F"}

    result = precision_at_k(retrieved_ids, relevant_ids, k=5)

    assert result == 0.4


def test_recall_at_k():
    retrieved_ids = ["A", "B", "C", "D", "E"]
    relevant_ids = {"A", "C", "F"}

    result = recall_at_k(retrieved_ids, relevant_ids, k=5)

    assert result == pytest.approx(2 / 3)


def test_precision_at_k_invalid_k():
    with pytest.raises(ValueError, match="k must be greater than zero"):
        precision_at_k(["A"], {"A"}, k=0)


def test_recall_at_k_invalid_k():
    with pytest.raises(ValueError, match="k must be greater than zero"):
        recall_at_k(["A"], {"A"}, k=0)


def test_precision_at_k_empty_relevant_ids():
    with pytest.raises(ValueError, match="relevant_ids cannot be empty"):
        precision_at_k(["A"], set(), k=5)


def test_recall_at_k_empty_relevant_ids():
    with pytest.raises(ValueError, match="relevant_ids cannot be empty"):
        recall_at_k(["A"], set(), k=5)