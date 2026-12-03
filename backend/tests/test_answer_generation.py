import json
from unittest.mock import MagicMock, patch

import pytest

from app.services.answer_generation import generate_answer


def test_generate_answer_returns_structured_response():
    mock_response = MagicMock()
    mock_response.content = [
        MagicMock(
            type="text",
            text=json.dumps(
                {
                    "answer": "Education develops expertise [1].",
                    "citations": [1],
                }
            ),
        )
    ]

    with (
        patch("app.services.answer_generation.anthropic.Anthropic") as mock_client,
        patch.dict(
            "os.environ",
            {
                "ANTHROPIC_API_KEY": "test-key",
                "ANTHROPIC_MODEL": "claude-sonnet-5",
            },
        ),
    ):
        mock_client.return_value.messages.create.return_value = mock_response

        result = generate_answer(
            question="How does education develop expertise?",
            context="[Source 1]\nPage: 2\nContent: Education develops knowledge.",
        )

    assert result == {
        "answer": "Education develops expertise [1].",
        "citations": [1],
    }


def test_generate_answer_rejects_invalid_json():
    mock_response = MagicMock()
    mock_response.content = [
        MagicMock(type="text", text="This is not JSON.")
    ]

    with (
        patch("app.services.answer_generation.anthropic.Anthropic") as mock_client,
        patch.dict(
            "os.environ",
            {
                "ANTHROPIC_API_KEY": "test-key",
                "ANTHROPIC_MODEL": "claude-sonnet-5",
            },
        ),
    ):
        mock_client.return_value.messages.create.return_value = mock_response

        with pytest.raises(ValueError, match="valid JSON"):
            generate_answer(
                question="What does the document say?",
                context="[Source 1]\nContent: Example.",
            )


def test_generate_answer_rejects_missing_api_key():
    with (
        patch.dict(
            "os.environ",
            {"ANTHROPIC_MODEL": "claude-sonnet-5"},
            clear=True,
        ),
        pytest.raises(RuntimeError, match="ANTHROPIC_API_KEY"),
    ):
        generate_answer(
            question="What does the document say?",
            context="Example context.",
        )


def test_generate_answer_rejects_missing_model():
    with (
        patch.dict(
            "os.environ",
            {"ANTHROPIC_API_KEY": "test-key"},
            clear=True,
        ),
        pytest.raises(RuntimeError, match="ANTHROPIC_MODEL"),
    ):
        generate_answer(
            question="What does the document say?",
            context="Example context.",
        )


@pytest.mark.parametrize(
    ("response_data", "expected_exception", "error_message"),
    [
        (
            {"answer": "", "citations": []},
            ValueError,
            "empty answer",
        ),
        (
            {"answer": "An answer.", "citations": ["1"]},
            TypeError,
            "integers",
        ),
        (
            {"answer": "An answer.", "citations": [True]},
            TypeError,
            "integers",
        ),
        (
            {"answer": "An answer.", "citations": [0]},
            ValueError,
            "positive",
        ),
        (
            {"answer": "An answer.", "citations": [-1]},
            ValueError,
            "positive",
        ),
        (
            {"answer": "An answer.", "citations": [1, 1]},
            ValueError,
            "unique",
        ),
    ],
)
def test_generate_answer_rejects_invalid_response_data(
    response_data,
    expected_exception,
    error_message,
):
    mock_response = MagicMock()
    mock_response.content = [
        MagicMock(type="text", text=json.dumps(response_data))
    ]

    with (
        patch("app.services.answer_generation.anthropic.Anthropic") as mock_client,
        patch.dict(
            "os.environ",
            {
                "ANTHROPIC_API_KEY": "test-key",
                "ANTHROPIC_MODEL": "claude-sonnet-5",
            },
        ),
    ):
        mock_client.return_value.messages.create.return_value = mock_response

        with pytest.raises(expected_exception, match=error_message):
            generate_answer(
                question="What does the document say?",
                context="[Source 1]\nContent: Example.",
            )


def test_generate_answer_asks_for_bold_key_phrases_only():
    mock_response = MagicMock()
    mock_response.content = [
        MagicMock(
            type="text",
            text=json.dumps({"answer": "**Education** matters [1].", "citations": [1]}),
        )
    ]

    with (
        patch("app.services.answer_generation.anthropic.Anthropic") as mock_client,
        patch.dict(
            "os.environ",
            {
                "ANTHROPIC_API_KEY": "test-key",
                "ANTHROPIC_MODEL": "claude-sonnet-5",
            },
        ),
    ):
        mock_client.return_value.messages.create.return_value = mock_response

        result = generate_answer(
            question="Why does education matter?",
            context="[Source 1]\nPage: 2\nContent: Education matters.",
        )

    system_prompt = mock_client.return_value.messages.create.call_args.kwargs["system"]
    assert "**double asterisks**" in system_prompt
    assert "Do not use any other Markdown formatting." in system_prompt
    # Bold markers are passed through unchanged for the frontend to render.
    assert result["answer"] == "**Education** matters [1]."
