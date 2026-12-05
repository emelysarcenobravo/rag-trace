"""
Private documents, end to end against a real database: a user sees their own
documents and the demo documents, never another user's.
"""

from unittest.mock import patch
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.auth import CurrentUser, get_current_user
from app.db.database import get_connection
from app.main import app
from app.services.embeddings import generate_embeddings
from app.services.semantic_search import search_documents
from app.services.vector_store import store_document_chunks

USER_A = CurrentUser(id=uuid4(), is_anonymous=False)
USER_B = CurrentUser(id=uuid4(), is_anonymous=True)

client = TestClient(app)

# One distinctive sentence per document, all about the same topic, so a search
# would happily return any of them if the visibility filter were missing.
TEXT = {
    "a": "Alpha Orchards harvested 300 tons of apples in the autumn season.",
    "b": "Beta Orchards harvested 900 tons of apples in the autumn season.",
    "demo": "Demo Orchards harvested 500 tons of apples in the autumn season.",
}


@pytest.fixture(scope="module")
def documents():
    """Three documents: owned by A, owned by B, and a shared demo document."""
    ids = {name: uuid4() for name in TEXT}
    owners = {"a": USER_A.id, "b": USER_B.id, "demo": None}

    with get_connection() as connection, connection.cursor() as cursor:
        for name, document_id in ids.items():
            cursor.execute(
                """
                INSERT INTO documents (id, filename, file_type, status, owner_id, is_demo)
                VALUES (%s, %s, 'application/pdf', 'completed', %s, %s)
                """,
                (document_id, f"isolation-{name}.pdf", owners[name], name == "demo"),
            )

    embeddings = generate_embeddings(list(TEXT.values()))
    for (name, text), embedding in zip(TEXT.items(), embeddings, strict=True):
        store_document_chunks(
            document_id=ids[name],
            chunks=[{"chunk_index": 0, "page_number": 1, "content": text}],
            embeddings=[embedding],
        )

    yield ids

    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute("DELETE FROM documents WHERE id = ANY(%s)", (list(ids.values()),))


def signed_in_as(user: CurrentUser):
    app.dependency_overrides[get_current_user] = lambda: user


def listed_ids(user: CurrentUser) -> set[str]:
    signed_in_as(user)
    response = client.get("/documents")
    assert response.status_code == 200
    return {document["id"] for document in response.json()}


def test_list_shows_own_and_demo_documents_only(documents):
    a_sees = listed_ids(USER_A)
    b_sees = listed_ids(USER_B)

    assert str(documents["a"]) in a_sees
    assert str(documents["demo"]) in a_sees
    assert str(documents["b"]) not in a_sees

    assert str(documents["b"]) in b_sees
    assert str(documents["demo"]) in b_sees
    assert str(documents["a"]) not in b_sees


def test_search_never_returns_another_users_passages(documents):
    results = search_documents(
        "How many tons of apples were harvested?", top_k=10, visible_to=USER_A.id
    )
    found = {result["document_id"] for result in results}

    assert str(documents["a"]) in found
    assert str(documents["demo"]) in found
    assert str(documents["b"]) not in found


def test_asking_about_another_users_document_is_a_404(documents):
    signed_in_as(USER_A)
    with patch("app.services.rag_service.generate_answer") as mock_generate:
        response = client.post(
            "/questions/ask",
            json={"question": "How many tons?", "document_id": str(documents["b"])},
        )

    assert response.status_code == 404
    assert response.json() == {"detail": "Document not found."}
    mock_generate.assert_not_called()


def test_asking_about_a_missing_document_looks_the_same(documents):
    signed_in_as(USER_A)
    response = client.post(
        "/questions/ask", json={"question": "How many tons?", "document_id": str(uuid4())}
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "Document not found."}


def test_asking_about_own_and_demo_documents_works(documents):
    signed_in_as(USER_B)
    for name in ("b", "demo"):
        with patch(
            "app.services.rag_service.generate_answer",
            return_value={"answer": "An answer [1].", "citations": [1]},
        ):
            response = client.post(
                "/questions/ask",
                json={"question": "How many tons?", "document_id": str(documents[name])},
            )
        assert response.status_code == 200, name


def test_claude_never_sees_another_users_text(documents):
    signed_in_as(USER_A)
    with patch(
        "app.services.rag_service.generate_answer",
        return_value={"answer": "An answer.", "citations": []},
    ) as mock_generate:
        response = client.post(
            "/questions/ask", json={"question": "How many tons of apples?", "top_k": 10}
        )

    assert response.status_code == 200
    context = mock_generate.call_args.kwargs["context"]
    assert TEXT["a"] in context
    assert TEXT["demo"] in context
    assert TEXT["b"] not in context
