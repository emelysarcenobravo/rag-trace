from unittest.mock import patch
from uuid import UUID, uuid4

import anthropic
import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import usage_limits
from app.services.document_access import VisibleDocument
from tests.conftest import TEST_USER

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

    with (
        patch(
            "app.api.routes.questions.answer_question",
            return_value=mock_result,
        ) as mock_answer,
        patch(
            "app.api.routes.questions.get_visible_document",
            return_value=VisibleDocument(filename="report.pdf", is_demo=False),
        ) as mock_visible,
    ):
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
    # Only the signed-in user's documents (and demo documents) are searched.
    assert called_arguments["visible_to"] == TEST_USER.id
    mock_visible.assert_called_once_with(UUID(document_id), TEST_USER.id)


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

BROWSER_ORIGIN = {"Origin": "http://localhost:5173"}


def test_ask_question_malformed_claude_response_returns_502_with_cors():
    with patch(
        "app.api.routes.questions.answer_question",
        side_effect=TypeError("Claude response must contain an answer string."),
    ):
        response = client.post(
            "/questions/ask",
            json={"question": "What are the main findings?"},
            headers=BROWSER_ORIGIN,
        )

    assert response.status_code == 502
    assert response.json() == {"detail": "Unable to generate an answer. Please try again."}
    # Without this header the browser hides the response and reports a network error.
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_ask_question_malformed_claude_response_is_logged(caplog):
    with patch(
        "app.api.routes.questions.answer_question",
        side_effect=TypeError("Claude response must contain an answer string."),
    ):
        client.post("/questions/ask", json={"question": "Why?"})

    assert (
        "Claude returned an unexpected response: "
        "Claude response must contain an answer string."
    ) in caplog.text


def make_claude_status_error(error_class, status_code, error_type, message):
    request = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
    body = {"type": "error", "error": {"type": error_type, "message": message}}
    return error_class(
        message,
        response=httpx.Response(status_code, request=request, json=body),
        body=body,
    )


@pytest.mark.parametrize(
    ("error", "logged"),
    [
        (
            make_claude_status_error(
                anthropic.BadRequestError,
                400,
                "invalid_request_error",
                "Your credit balance is too low to access the Anthropic API.",
            ),
            (
                "Claude API error: BadRequestError (400) invalid_request_error: "
                "Your credit balance is too low to access the Anthropic API."
            ),
        ),
        (
            make_claude_status_error(
                anthropic.NotFoundError, 404, "not_found_error", "model: claude-unknown"
            ),
            "Claude API error: NotFoundError (404) not_found_error: model: claude-unknown",
        ),
        (
            anthropic.APIConnectionError(
                request=httpx.Request("POST", "https://api.anthropic.com/v1/messages")
            ),
            "Claude API error: APIConnectionError",
        ),
    ],
)
def test_ask_question_claude_api_error_returns_502_and_logs_why(caplog, error, logged):
    with patch("app.api.routes.questions.answer_question", side_effect=error):
        response = client.post(
            "/questions/ask",
            json={"question": "Why?"},
            headers=BROWSER_ORIGIN,
        )

    assert response.status_code == 502
    assert response.json() == {"detail": "Unable to generate an answer. Please try again."}
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert logged in caplog.text


def test_ask_question_over_the_limit_returns_429_with_retry_after():
    with patch(
        "app.api.routes.questions.answer_question",
        side_effect=usage_limits.LimitExceeded("You've reached the limit.", retry_after_seconds=3600),
    ):
        response = client.post(
            "/questions/ask", json={"question": "Why?"}, headers=BROWSER_ORIGIN
        )

    assert response.status_code == 429
    assert response.json() == {"detail": "You've reached the limit."}
    assert response.headers["retry-after"] == "3600"
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_suggested_question_about_a_sample_uses_its_saved_answer():
    document_id = str(uuid4())
    saved = object()
    with (
        patch(
            "app.api.routes.questions.get_visible_document",
            return_value=VisibleDocument(filename="the-gift-of-the-magi.pdf", is_demo=True),
        ),
        patch("app.api.routes.questions.find_saved_answer", return_value=saved) as find,
        patch("app.api.routes.questions.answer_question", return_value={"answer": "A", "citations": [], "sources": []}) as answer,
    ):
        client.post(
            "/questions/ask",
            json={"question": "What does Della sell?", "document_id": document_id},
        )

    find.assert_called_once_with("the-gift-of-the-magi.pdf", "What does Della sell?", 5)
    assert answer.call_args.kwargs["saved_answer"] is saved


def test_questions_about_own_documents_never_use_saved_answers():
    with (
        patch(
            "app.api.routes.questions.get_visible_document",
            return_value=VisibleDocument(filename="mine.pdf", is_demo=False),
        ),
        patch("app.api.routes.questions.find_saved_answer") as find,
        patch("app.api.routes.questions.answer_question", return_value={"answer": "A", "citations": [], "sources": []}) as answer,
    ):
        client.post("/questions/ask", json={"question": "Why?", "document_id": str(uuid4())})

    find.assert_not_called()
    assert answer.call_args.kwargs["saved_answer"] is None


def test_counting_toward_limits_happens_only_before_a_claude_call():
    with (
        patch("app.api.routes.questions.answer_question", return_value={"answer": "A", "citations": [], "sources": []}) as answer,
        patch("app.api.routes.questions.usage_limits.check_and_record") as record,
    ):
        client.post("/questions/ask", json={"question": "Why?"})
        record.assert_not_called()  # answer_question decides when to count

        answer.call_args.kwargs["before_generation"]()
        record.assert_called_once_with(TEST_USER.id, "question")
