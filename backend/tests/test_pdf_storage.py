from unittest.mock import patch
from uuid import uuid4

import httpx
import pytest

from app.core.auth import CurrentUser
from app.services import pdf_storage
from app.services.pdf_storage import PdfStorageError, StoredDocument

USER = CurrentUser(id=uuid4(), is_anonymous=False, access_token="user-token")
OTHER_USER_ID = uuid4()


@pytest.fixture(autouse=True)
def local_supabase(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "http://127.0.0.1:54321")
    monkeypatch.delenv("SUPABASE_PUBLISHABLE_KEY", raising=False)


def response(status: int, content: bytes = b"") -> httpx.Response:
    return httpx.Response(status, content=content)


def own_file() -> tuple[str, StoredDocument]:
    name = pdf_storage.object_name(USER.id, uuid4())
    return name, StoredDocument(storage_path=pdf_storage.storage_path_for(name), is_demo=False)


def test_save_uploads_into_the_bucket_as_the_user_without_overwriting():
    name = pdf_storage.object_name(USER.id, uuid4())
    with patch("app.services.pdf_storage.httpx.post", return_value=response(200)) as post:
        pdf_storage.save_pdf(USER, name, b"%PDF-1")

    url = post.call_args.args[0]
    headers = post.call_args.kwargs["headers"]
    assert url == f"http://127.0.0.1:54321/storage/v1/object/documents/{name}"
    assert headers["Authorization"] == "Bearer user-token"
    assert headers["Content-Type"] == "application/pdf"
    assert headers["x-upsert"] == "false"
    assert "apikey" not in headers
    assert post.call_args.kwargs["content"] == b"%PDF-1"


def test_the_publishable_key_is_sent_when_configured(monkeypatch):
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "public-key")
    with patch("app.services.pdf_storage.httpx.post", return_value=response(200)) as post:
        pdf_storage.save_pdf(USER, "name", b"%PDF-1")

    assert post.call_args.kwargs["headers"]["apikey"] == "public-key"


@pytest.mark.parametrize(
    "outcome",
    [response(400), response(403), response(500), httpx.ConnectError("refused")],
)
def test_save_failures_raise(outcome):
    options = {"side_effect": outcome} if isinstance(outcome, Exception) else {"return_value": outcome}
    with (
        patch("app.services.pdf_storage.httpx.post", **options),
        pytest.raises(PdfStorageError),
    ):
        pdf_storage.save_pdf(USER, "name", b"%PDF-1")


def test_reads_the_users_own_file_from_storage():
    name, document = own_file()
    with patch("app.services.pdf_storage.httpx.get", return_value=response(200, b"%PDF-1")) as get:
        assert pdf_storage.read_pdf(USER, document) == b"%PDF-1"

    assert get.call_args.args[0] == (
        f"http://127.0.0.1:54321/storage/v1/object/authenticated/documents/{name}"
    )
    assert get.call_args.kwargs["headers"]["Authorization"] == "Bearer user-token"


@pytest.mark.parametrize("status", [400, 404])
def test_a_missing_stored_file_is_none(status):
    _name, document = own_file()
    with patch("app.services.pdf_storage.httpx.get", return_value=response(status)):
        assert pdf_storage.read_pdf(USER, document) is None


def test_storage_errors_while_reading_raise():
    _name, document = own_file()
    with (
        patch("app.services.pdf_storage.httpx.get", return_value=response(500)),
        pytest.raises(PdfStorageError),
    ):
        pdf_storage.read_pdf(USER, document)


@pytest.mark.parametrize(
    "storage_path",
    [
        # Someone else's folder: never even requested.
        f"supabase://documents/{OTHER_USER_ID}/{uuid4()}.pdf",
        # Anything that isn't exactly <user id>/<document id>.pdf.
        f"supabase://documents/{USER.id}/../{OTHER_USER_ID}/{uuid4()}.pdf",
        f"supabase://documents/{USER.id}/{uuid4()}.pdf?x=1",
        f"supabase://documents/{USER.id}/notes.txt",
        f"supabase://other-bucket/{USER.id}/{uuid4()}.pdf",
    ],
)
def test_never_asks_storage_for_files_outside_the_users_folder(storage_path):
    with patch("app.services.pdf_storage.httpx.get") as get:
        assert pdf_storage.read_pdf(USER, StoredDocument(storage_path, is_demo=False)) is None
    get.assert_not_called()


def test_guest_documents_have_no_pdf():
    with patch("app.services.pdf_storage.httpx.get") as get:
        assert pdf_storage.read_pdf(USER, StoredDocument(None, is_demo=False)) is None
    get.assert_not_called()


def test_reads_sample_pdfs_from_the_demo_folder():
    sample = "demo_documents/the-way-to-wealth.pdf"
    expected = (pdf_storage.BACKEND_DIRECTORY / sample).read_bytes()

    assert pdf_storage.read_pdf(USER, StoredDocument(sample, is_demo=True)) == expected


@pytest.mark.parametrize(
    "storage_path",
    [
        "demo_documents/../app/main.py",
        "demo_documents/manifest.json",
        "demo_documents/text/the-way-to-wealth.txt",
        "/etc/passwd",
        "demo_documents/missing.pdf",
    ],
)
def test_sample_paths_outside_the_demo_folder_are_refused(storage_path):
    assert pdf_storage.read_pdf(USER, StoredDocument(storage_path, is_demo=True)) is None


def test_reads_uploads_kept_on_disk_by_earlier_versions(tmp_path, monkeypatch):
    monkeypatch.setattr(pdf_storage, "BACKEND_DIRECTORY", tmp_path)
    monkeypatch.setattr(pdf_storage, "LEGACY_UPLOAD_DIRECTORY", tmp_path / "uploads")
    (tmp_path / "uploads").mkdir()
    (tmp_path / "uploads" / "old.pdf").write_bytes(b"%PDF-old")
    (tmp_path / "secret.pdf").write_bytes(b"%PDF-secret")

    assert pdf_storage.read_pdf(USER, StoredDocument("uploads/old.pdf", is_demo=False)) == b"%PDF-old"
    assert pdf_storage.read_pdf(USER, StoredDocument("uploads/../secret.pdf", is_demo=False)) is None
    assert pdf_storage.read_pdf(USER, StoredDocument("uploads/missing.pdf", is_demo=False)) is None


def test_delete_ignores_network_errors():
    with patch("app.services.pdf_storage.httpx.delete", side_effect=httpx.ConnectError("refused")):
        pdf_storage.delete_pdf(USER, "name")
