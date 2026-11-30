from uuid import UUID

import anthropic
import psycopg
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.rag_service import answer_question

router = APIRouter()


class QuestionRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    top_k: int = Field(default=5, ge=1, le=10)
    document_id: UUID | None = None


@router.post("/ask")
def ask_question(request: QuestionRequest):
    """
    Answer a question using retrieved document context.
    """
    try:
        return answer_question(
            question=request.question,
            top_k=request.top_k,
            document_id=request.document_id,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

    except RuntimeError:
        raise HTTPException(
            status_code=503,
            detail="Question answering service is not configured.",
        ) from None

    except anthropic.APIError:
        raise HTTPException(
            status_code=502,
            detail="Unable to generate an answer. Please try again.",
        ) from None

    except psycopg.Error:
        raise HTTPException(
            status_code=503,
            detail="Unable to retrieve document information.",
        ) from None