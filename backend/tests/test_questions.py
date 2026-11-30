from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_ask_question_success():
    document_id = str(uuid4())

    mock_result = {
        "answer": "The document identifies three main findings.",
        "sources": [
            {
                "chunk_id": str(uuid4()),
                "document_id": document_id,
                "filename": "research.pdf",
                "page_number": 4,
                "similarity": 0.92,
            }
        ],
    }

    with patch(
        "app.api.routes.questions.answer_question",
        return_value=mock_result,
    ) as mock_answer:
        response = client.post(
            "/questions/ask",
            json={
                "question": "What are the main findings?",
                "top_k": 5,
                "document_id": document_id,
            },
        )

    assert response.status_code == 200
    assert response.json() == mock_result

    mock_answer.assert_called_once()

    called_arguments = mock_answer.call_args.kwargs

    assert called_arguments["question"] == "What are the main findings?"
    assert called_arguments["top_k"] == 5
    assert called_arguments["document_id"] == UUID(document_id)


def test_ask_question_empty_query():
    response = client.post(
        "/questions/ask",
        json={"question": ""},
    )

    assert response.status_code == 422


def test_ask_question_invalid_top_k():
    response = client.post(
        "/questions/ask",
        json={
            "question": "What are the findings?",
            "top_k": 0,
        },
    )

    assert response.status_code == 422


def test_ask_question_service_not_configured():
    with patch(
        "app.api.routes.questions.answer_question",
        side_effect=RuntimeError("ANTHROPIC_API_KEY is not configured."),
    ):
        response = client.post(
            "/questions/ask",
            json={"question": "What are the findings?"},
        )

    assert response.status_code == 503
    assert response.json()["detail"] == (
        "Question answering service is not configured."
    )