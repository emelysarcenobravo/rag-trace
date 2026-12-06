"""
Where uploaded PDFs are kept, and how to read them back.

- Accounts: a private Supabase Storage bucket ("documents"), one folder per
  user: documents/<user id>/<document id>.pdf. The server's own disk can't
  be used, because the host (Hugging Face Spaces) wipes it on every restart.
- Guests: the PDF isn't kept (only the extracted text, until cleanup).
- Demo samples: the verified files in backend/demo_documents.

Storage is called *as the signed-in user*, with their own access token, so
Supabase's storage policies (supabase/migrations/*_account_pdf_storage.sql)
only let them touch their own folder. The backend needs no secret key for it.
"""

import re
from dataclasses import dataclass
from pathlib import Path
from uuid import UUID

import httpx

from app.core import settings
from app.core.auth import CurrentUser, supabase_url

BUCKET = "documents"
STORAGE_PREFIX = f"supabase://{BUCKET}/"
TIMEOUT_SECONDS = 30

BACKEND_DIRECTORY = Path(__file__).resolve().parents[2]
DEMO_DIRECTORY = BACKEND_DIRECTORY / "demo_documents"
# Uploads saved by earlier versions, which kept every PDF on the server's disk.
LEGACY_UPLOAD_DIRECTORY = BACKEND_DIRECTORY / "uploads"

# <user id>/<document id>.pdf, both lowercase UUIDs. Nothing else is accepted.
_UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
_OBJECT_NAME = re.compile(rf"(?P<owner>{_UUID})/{_UUID}\.pdf")


class PdfStorageError(Exception):
    """Supabase Storage couldn't be reached or refused the request."""


@dataclass(frozen=True)
class StoredDocument:
    """What the database knows about a document's file."""

    storage_path: str | None
    is_demo: bool


def object_name(user_id: UUID, document_id: UUID) -> str:
    return f"{user_id}/{document_id}.pdf"


def storage_path_for(name: str) -> str:
    """The value saved in documents.storage_path for a file in the bucket."""
    return f"{STORAGE_PREFIX}{name}"


def _headers(access_token: str) -> dict[str, str]:
    headers = {"Authorization": f"Bearer {access_token}"}
    publishable_key = settings.supabase_publishable_key()
    if publishable_key:
        headers["apikey"] = publishable_key
    return headers


def _object_url(name: str, *, authenticated: bool = False) -> str:
    kind = "object/authenticated" if authenticated else "object"
    return f"{supabase_url()}/storage/v1/{kind}/{BUCKET}/{name}"


def save_pdf(user: CurrentUser, name: str, pdf_bytes: bytes) -> None:
    """Upload a PDF into the user's folder. Never overwrites an existing file."""
    try:
        response = httpx.post(
            _object_url(name),
            content=pdf_bytes,
            headers={
                **_headers(user.access_token),
                "Content-Type": "application/pdf",
                "x-upsert": "false",
            },
            timeout=TIMEOUT_SECONDS,
        )
    except httpx.HTTPError as error:
        raise PdfStorageError("Supabase Storage could not be reached.") from error
    if not response.is_success:
        raise PdfStorageError(f"Supabase Storage refused the upload ({response.status_code}).")


def delete_pdf(user: CurrentUser, name: str) -> None:
    """Best effort: remove a file the user just uploaded (used to undo a failed upload)."""
    try:
        httpx.delete(_object_url(name), headers=_headers(user.access_token), timeout=TIMEOUT_SECONDS)
    except httpx.HTTPError:
        pass


def _download(user: CurrentUser, name: str) -> bytes | None:
    try:
        response = httpx.get(
            _object_url(name, authenticated=True),
            headers=_headers(user.access_token),
            timeout=TIMEOUT_SECONDS,
        )
    except httpx.HTTPError as error:
        raise PdfStorageError("Supabase Storage could not be reached.") from error
    # Storage answers 400 or 404 for a missing file (or one the user can't read).
    if response.status_code in (400, 404):
        return None
    if not response.is_success:
        raise PdfStorageError(f"Supabase Storage refused the download ({response.status_code}).")
    return response.content


def _read_inside(directory: Path, relative_path: str) -> bytes | None:
    """Read a file only if it really is directly inside `directory`."""
    path = (BACKEND_DIRECTORY / relative_path).resolve()
    if path.parent != directory.resolve() or path.suffix.lower() != ".pdf" or not path.is_file():
        return None
    return path.read_bytes()


def read_pdf(user: CurrentUser, document: StoredDocument) -> bytes | None:
    """
    The document's PDF, or None when it wasn't kept (guest uploads) or no
    longer exists. The caller must already have checked that the user may see
    the document. Raises PdfStorageError if Supabase Storage fails.
    """
    path = document.storage_path
    if not path:
        return None

    if document.is_demo:
        return _read_inside(DEMO_DIRECTORY, path)

    if path.startswith(STORAGE_PREFIX):
        name = path.removeprefix(STORAGE_PREFIX)
        match = _OBJECT_NAME.fullmatch(name)
        # Only ever ask for a file in the user's own folder.
        if not match or match["owner"] != str(user.id):
            return None
        return _download(user, name)

    return _read_inside(LEGACY_UPLOAD_DIRECTORY, path)
