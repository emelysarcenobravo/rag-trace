
from unittest.mock import MagicMock, patch

import pytest

from app.services.embeddings import (
    EMBEDDING_DIMENSION,
    generate_embeddings,
    get_embedding_model,
)


def test_generate_embeddings_returns_vectors():
    mock_model = MagicMock()
    mock_model.encode.return_value.tolist.return_value = [
        [0.1] * EMBEDDING_DIMENSION
    ]

    with patch(
        "app.services.embeddings.get_embedding_model",
        return_value=mock_model,
    ):
        embeddings = generate_embeddings(["RagTrace is a RAG application."])

    assert len(embeddings) == 1
    assert len(embeddings[0]) == EMBEDDING_DIMENSION


def test_generate_embeddings_handles_multiple_texts():
    mock_model = MagicMock()
    mock_model.encode.return_value.tolist.return_value = [
        [0.1] * EMBEDDING_DIMENSION,
        [0.2] * EMBEDDING_DIMENSION,
    ]

    with patch(
        "app.services.embeddings.get_embedding_model",
        return_value=mock_model,
    ):
        embeddings = generate_embeddings(
            ["First document chunk.", "Second document chunk."]
        )

    assert len(embeddings) == 2


def test_generate_embeddings_returns_empty_list():
    assert generate_embeddings([]) == []


def test_generate_embeddings_rejects_empty_text():
    with pytest.raises(ValueError):
        generate_embeddings([""])


def test_get_embedding_model_reuses_loaded_model():
    import app.services.embeddings as embeddings_module

    mock_model = MagicMock()
    embeddings_module._model = None

    with patch(
        "app.services.embeddings.SentenceTransformer",
        return_value=mock_model,
    ) as mock_constructor:
        first_model = get_embedding_model()
        second_model = get_embedding_model()

    assert first_model is second_model
    mock_constructor.assert_called_once_with(
        embeddings_module.MODEL_NAME
    )

    embeddings_module._model = None

def test_real_model_generates_valid_embedding():
    embeddings = generate_embeddings(
        ["RagTrace is an AI-powered document research assistant."]
    )

    assert len(embeddings) == 1
    assert len(embeddings[0]) == EMBEDDING_DIMENSION
    assert all(isinstance(value, float) for value in embeddings[0])
