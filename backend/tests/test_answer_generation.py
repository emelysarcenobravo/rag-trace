import json
from unittest.mock import MagicMock, patch

import pytest

from app.services.answer_generation import generate_answer


@pytest.fixture(autouse=True)
def fake_answers_off(monkeypatch):
    """Start every test with fake mode off, even if a developer's .env turns it on."""
    monkeypatch.delenv("RAGTRACE_FAKE_ANSWERS", raising=False)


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


FAKE_CONTEXT = (
    "[Source 1]\nDocument: a.pdf\nPage: 1\nContent: First passage.\n\n"
    "[Source 2]\nDocument: a.pdf\nPage: 2\nContent: Second passage.\n\n"
    "[Source 3]\nDocument: b.pdf\nPage: 1\nContent: Third passage."
)


@pytest.mark.parametrize("value", ["1", "true", "TRUE", " yes "])
def test_fake_answers_mode_never_calls_claude(value):
    with (
        patch("app.services.answer_generation.anthropic.Anthropic") as mock_client,
        # No API key or model needed: fake mode must work without them.
        patch.dict(
            "os.environ",
            {"RAGTRACE_FAKE_ANSWERS": value, "ANTHROPIC_API_KEY": "", "ANTHROPIC_MODEL": ""},
        ),
    ):
        result = generate_answer(question="What is this?", context=FAKE_CONTEXT)

    mock_client.assert_not_called()
    assert result["citations"] == [1, 2]
    assert result["answer"].startswith(
        "**Development mode: this is a fake answer. Claude was not called.**"
    )
    assert "[1] [2]" in result["answer"]


def test_fake_answers_mode_cites_only_retrieved_sources():
    single_source = "[Source 1]\nDocument: a.pdf\nPage: 1\nContent: Only passage."

    with patch.dict("os.environ", {"RAGTRACE_FAKE_ANSWERS": "true"}):
        result = generate_answer(question="What is this?", context=single_source)

    assert result["citations"] == [1]


def test_fake_answers_mode_still_validates_the_question():
    with (
        patch.dict("os.environ", {"RAGTRACE_FAKE_ANSWERS": "true"}),
        pytest.raises(ValueError, match="Question cannot be empty."),
    ):
        generate_answer(question="  ", context=FAKE_CONTEXT)


@pytest.mark.parametrize("value", ["", "0", "false", "no", "maybe"])
def test_fake_answers_mode_is_off_unless_explicitly_enabled(value):
    # With fake mode off, the real path runs and needs an API key.
    with (
        patch.dict("os.environ", {"RAGTRACE_FAKE_ANSWERS": value, "ANTHROPIC_API_KEY": ""}),
        pytest.raises(RuntimeError, match="ANTHROPIC_API_KEY is not configured."),
    ):
        generate_answer(question="What is this?", context=FAKE_CONTEXT)
