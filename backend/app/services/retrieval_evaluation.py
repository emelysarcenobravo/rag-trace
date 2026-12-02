def precision_at_k(
    retrieved_ids: list[str],
    relevant_ids: set[str],
    k: int,
) -> float:
    """Calculate the proportion of the top-k retrieved chunks that are relevant."""
    if k <= 0:
        raise ValueError("k must be greater than zero.")

    if not relevant_ids:
        raise ValueError("relevant_ids cannot be empty.")

    top_k_results = retrieved_ids[:k]

    if not top_k_results:
        return 0.0

    relevant_retrieved = sum(
        chunk_id in relevant_ids
        for chunk_id in top_k_results
    )

    return relevant_retrieved / k


def recall_at_k(
    retrieved_ids: list[str],
    relevant_ids: set[str],
    k: int,
) -> float:
    """Calculate the proportion of relevant chunks found in the top-k results."""
    if k <= 0:
        raise ValueError("k must be greater than zero.")

    if not relevant_ids:
        raise ValueError("relevant_ids cannot be empty.")

    top_k_results = retrieved_ids[:k]

    relevant_retrieved = sum(
        chunk_id in relevant_ids
        for chunk_id in top_k_results
    )

    return relevant_retrieved / len(relevant_ids)