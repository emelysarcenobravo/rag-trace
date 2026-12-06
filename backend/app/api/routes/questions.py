import logging
from typing import Annotated
from uuid import UUID

import anthropic
import psycopg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.auth import CurrentUser, get_current_user
from app.services import usage_limits
from app.services.document_access import get_visible_document
from app.services.rag_service import answer_question
from app.services.saved_answers import find_saved_answer

router = APIRouter()

logger = logging.getLogger(__name__)

ANSWER_UNAVAILABLE_MESSAGE = "Unable to generate an answer. Please try again."
DOCUMENT_NOT_FOUND_MESSAGE = "Document not found."


def describe_claude_error(error: anthropic.APIError) -> str:
    """
    A one-line summary of a Claude API error for the server log, such as
    "BadRequestError (400) invalid_request_error: Your credit balance is too low".

    Uses only the error class, HTTP status, and Anthropic's error type and
    message, which never contain the API key.
    """
    status = getattr(error, "status_code", None)
    body = error.body if isinstance(error.body, dict) else {}
    details = body.get("error") if isinstance(body.get("error"), dict) else {}

    summary = type(error).__name__
    if status is not None:
        summary += f" ({status})"
    if details.get("type"):
        summary += f" {details['type']}"
    if details.get("message"):
        summary += f": {details['message']}"
    return summary


class QuestionRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    top_k: int = Field(default=5, ge=1, le=10)
    document_id: UUID | None = None


@router.post("/ask")
def ask_question(
    request: QuestionRequest,
    user: Annotated[CurrentUser, Depends(get_current_user)],
):
    """
    Answer a question using the documents the signed-in user may read:
    their own uploads and the demo documents.
    """
    try:
        saved_answer = None
        if request.document_id is not None:
            # Asking about someone else's document gets the same 404 as a
            # document that doesn't exist, so ids can't be probed.
            document = get_visible_document(request.document_id, user.id)
            if document is None:
                raise HTTPException(status_code=404, detail=DOCUMENT_NOT_FOUND_MESSAGE)
            # A demo's suggested question may have a saved answer (no Claude call).
            if document.is_demo:
                saved_answer = find_saved_answer(document.filename, request.question, request.top_k)

        return answer_question(
            question=request.question,
            top_k=request.top_k,
            document_id=request.document_id,
            visible_to=user.id,
            saved_answer=saved_answer,
            # Only questions that call Claude count toward the limits.
            before_generation=lambda: usage_limits.check_and_record(user.id, "question"),
        )

    except usage_limits.LimitExceeded as error:
        raise HTTPException(
            status_code=429,
            detail=error.message,
            headers={"Retry-After": str(error.retry_after_seconds)},
        ) from None

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

    except TypeError as error:
        # Claude's reply had the wrong structure (see generate_answer). Without
        # this, the error escapes as a 500 that has no CORS header, and the
        # browser reports it as a network failure.
        logger.warning("Claude returned an unexpected response: %s", error)
        raise HTTPException(
            status_code=502,
            detail=ANSWER_UNAVAILABLE_MESSAGE,
        ) from None

    except RuntimeError:
        raise HTTPException(
            status_code=503,
            detail="Question answering service is not configured.",
        ) from None

    except anthropic.APIError as error:
        # Users get a generic message; the log says why (e.g. no credits,
        # unknown model, rate limit).
        logger.warning("Claude API error: %s", describe_claude_error(error))
        raise HTTPException(
            status_code=502,
            detail=ANSWER_UNAVAILABLE_MESSAGE,
        ) from None

    except psycopg.Error:
        raise HTTPException(
            status_code=503,
            detail="Unable to retrieve document information.",
        ) from None