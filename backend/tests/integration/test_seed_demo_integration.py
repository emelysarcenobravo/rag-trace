"""Seeding one sample document into a real database."""

from uuid import uuid4

from fastapi.testclient import TestClient

from app.core.auth import CurrentUser, get_current_user
from app.db.database import get_connection
from app.main import app
from scripts.seed_demo import (
    delete_documents,
    existing_demo_ids,
    load_manifest,
    seed_document,
)

client = TestClient(app)


def test_seeded_sample_is_a_completed_demo_document_everyone_can_see():
    entry = next(item for item in load_manifest() if item["file"] == "the-gift-of-the-magi.pdf")
    # Samples a developer already loaded are left alone: only the document this
    # test creates is checked and removed.
    before = set(existing_demo_ids(entry["file"]))

    try:
        chunk_count = seed_document(entry)
        new_ids = set(existing_demo_ids(entry["file"])) - before
        assert len(new_ids) == 1
        document_id = new_ids.pop()

        with get_connection() as connection, connection.cursor() as cursor:
            cursor.execute(
                "SELECT owner_id, is_demo, status FROM documents WHERE id = %s", (document_id,)
            )
            assert cursor.fetchone() == (None, True, "completed")
        assert chunk_count > 0

        # Any signed-in user, here a brand-new guest, sees it.
        app.dependency_overrides[get_current_user] = lambda: CurrentUser(
            id=uuid4(), is_anonymous=True
        )
        listed = {document["id"]: document for document in client.get("/documents").json()}
        assert listed[str(document_id)]["is_demo"] is True
    finally:
        delete_documents(list(set(existing_demo_ids(entry["file"])) - before))
