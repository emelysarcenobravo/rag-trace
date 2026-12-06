from collections.abc import Callable
from uuid import UUID

from app.core.config import get_retrieval_top_k
from app.services.answer_generation import generate_answer
from app.services.saved_answers import SavedAnswer, matches_results
from app.services.semantic_search import search_documents


def answer_question(
    question: str,
    top_k: int | None = None,
    document_id: UUID | None = None,
    *,
    visible_to: UUID | None,
    saved_answer: SavedAnswer | None = None,
    before_generation: Callable[[], None] | None = None,
) -> dict:
    """
    Retrieve relevant document chunks and generate an answer with citations.

    Only documents visible to `visible_to` (the user's own and the demo
    documents) are searched; see search_documents.

    `saved_answer` (a demo's suggested question) is used instead of calling
    Claude when the fresh search returns the passages it cites. Otherwise
    `before_generation` runs right before Claude is called (e.g. to count the
    question toward usage limits; it may raise to stop).
    """
    if not question or not question.strip():
        raise ValueError("Question cannot be empty.")
    if top_k is None:
            top_k = get_retrieval_top_k()

    if top_k is None:
        top_k = get_retrieval_top_k()

    results = search_documents(
        query=question,
        top_k=top_k,
        document_id=document_id,
        visible_to=visible_to,
    )

    if not results:
        return {
            "answer": (
                "I couldn't find relevant information "
                "in the available documents."
            ),
            "citations": [],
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

    if saved_answer is not None and matches_results(saved_answer, results):
        answer_result = {
            "answer": saved_answer.answer,
            "citations": [citation.source for citation in saved_answer.citations],
        }
    else:
        if before_generation is not None:
            before_generation()
        answer_result = generate_answer(
            question=question,
            context=context,
        )

    answer = answer_result["answer"]
    citation_numbers = answer_result["citations"]

    citations = []

    for source_number in citation_numbers:
        if (
            isinstance(source_number, bool)
            or not isinstance(source_number, int)
            or source_number < 1
            or source_number > len(results)
        ):
            raise ValueError(
                "Claude cited a source that was not retrieved."
            )

        result = results[source_number - 1]

        quote = result["content"][:300].rstrip()
        if len(result["content"]) > 300:
            quote += "..."

        citations.append(
            {
                "source": source_number,
                "chunk_id": result["chunk_id"],
                "document_id": result["document_id"],
                "filename": result["filename"],
                "page_number": result["page_number"],
                "quote": quote,
            }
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
            # The whole passage, so the reader can check the full context
            # behind the 300-character excerpt.
            "content": result["content"],
        }
        for result in results
    ]

    return {
        "answer": answer,
        "citations": citations,
        "sources": sources,
    }