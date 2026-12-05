import json
from pathlib import Path
from uuid import UUID

from app.services.retrieval_evaluation import (
    precision_at_k,
    recall_at_k,
)
from app.services.semantic_search import search_documents

DEFAULT_DATASET_PATH = (
    Path(__file__).resolve().parents[2]
    / "tests"
    / "fixtures"
    / "retrieval_eval.json"
)


def load_evaluation_dataset(
    dataset_path: Path = DEFAULT_DATASET_PATH,
) -> list[dict]:
    """Load manually labeled retrieval evaluation questions."""
    with dataset_path.open(encoding="utf-8") as file:
        return json.load(file)


def evaluate_retrieval(
    dataset: list[dict] | None = None,
    k: int = 5,
) -> dict:
    """Evaluate semantic retrieval against manually labeled relevant chunks."""
    if k <= 0:
        raise ValueError("k must be greater than zero.")

    if dataset is None:
        dataset = load_evaluation_dataset()

    if not dataset:
        raise ValueError("Evaluation dataset cannot be empty.")

    results = []

    for item in dataset:
        retrieved = search_documents(
            query=item["question"],
            top_k=k,
            document_id=UUID(item["document_id"]),
            # Offline developer tool: evaluates retrieval over every document.
            visible_to=None,
        )

        retrieved_ids = [
            result["chunk_id"] for result in retrieved
        ]

        relevant_ids = set(item["relevant_chunk_ids"])

        precision = precision_at_k(
            retrieved_ids,
            relevant_ids,
            k,
        )

        recall = recall_at_k(
            retrieved_ids,
            relevant_ids,
            k,
        )

        results.append(
            {
                "question": item["question"],
                "retrieved_chunk_ids": retrieved_ids,
                "relevant_chunk_ids": list(relevant_ids),
                "precision_at_k": precision,
                "recall_at_k": recall,
            }
        )

    return {
        "k": k,
        "total_questions": len(results),
        "average_precision_at_k": sum(
            result["precision_at_k"] for result in results
        ) / len(results),
        "average_recall_at_k": sum(
            result["recall_at_k"] for result in results
        ) / len(results),
        "results": results,
    }