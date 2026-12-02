from uuid import UUID

from app.core.config import get_retrieval_top_k
from app.services.answer_generation import generate_answer
from app.services.semantic_search import search_documents


def answer_question(
    question: str,
    top_k: int | None = None,
    document_id: UUID | None = None,
) -> dict:
    """
    Retrieve relevant document chunks and generate an answer.
    """
    if not question or not question.strip():
        raise ValueError("Question cannot be empty.")
    if top_k is None:
            top_k = get_retrieval_top_k()

    results = search_documents(
        query=question,
        top_k=top_k,
        document_id=document_id,
    )

    if not results:
        return {
            "answer": (
                "I couldn't find relevant information "
                "in the available documents."
            ),
            "sources": [],
        }

    context_parts = []

    for index, result in enumerate(results, start=1):
        context_parts.append(
            f"[Source {index}]\n"
            f"Document: {result['filename']}\n"
            f"Page: {result['page_number']}\n"
            f"Content: {result['content']}"
        )

    context = "\n\n".join(context_parts)

    answer = generate_answer(
        question=question,
        context=context,
    )

    sources = [
    {
        "chunk_id": result["chunk_id"],
        "document_id": result["document_id"],
        "filename": result["filename"],
        "page_number": result["page_number"],
        "excerpt": (
            result["content"][:300].rstrip() + "..."
            if len(result["content"]) > 300
            else result["content"]
        ),
        "similarity": result["similarity"],
    }
    for result in results
]

    return {
        "answer": answer,
        "sources": sources,
    }
