import os

from dotenv import load_dotenv

load_dotenv()


def get_retrieval_top_k() -> int:
    """Return the configured default number of chunks to retrieve."""
    value = os.getenv("RETRIEVAL_TOP_K", "3")

    try:
        top_k = int(value)
    except ValueError as exc:
        raise ValueError(
            "RETRIEVAL_TOP_K must be an integer."
        ) from exc

    if top_k <= 0:
        raise ValueError(
            "RETRIEVAL_TOP_K must be greater than zero."
        )
        
    return top_k
