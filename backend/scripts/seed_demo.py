"""
Load the public-domain sample documents into the demo workspace.

Every PDF listed in demo_documents/manifest.json is processed like a normal
upload and stored as a demo document (is_demo = true, no owner), so every
visitor (demo, guest, or account) can search it, and nobody can change it.

Run from the backend/ directory (with the virtual environment active):

    python -m scripts.seed_demo              # load samples that aren't loaded yet
    python -m scripts.seed_demo --replace    # reload all samples

Each PDF's SHA-256 must match the manifest, so only the verified files are
ever loaded.
"""

import argparse
import hashlib
import json
from pathlib import Path
from uuid import UUID, uuid4

from app.db.database import get_connection
from app.services.document_ingestion import ingest_document, update_document_status
from app.services.document_processor import extract_pages

DEMO_DIRECTORY = Path(__file__).resolve().parents[1] / "demo_documents"


def load_manifest() -> list[dict]:
    manifest = json.loads((DEMO_DIRECTORY / "manifest.json").read_text(encoding="utf-8"))
    return manifest["documents"]


def read_verified_pdf(entry: dict) -> bytes:
    """The PDF's bytes, after checking them against the manifest's SHA-256."""
    pdf_bytes = (DEMO_DIRECTORY / entry["file"]).read_bytes()
    if hashlib.sha256(pdf_bytes).hexdigest() != entry["pdf"]["sha256"]:
        raise SystemExit(f"{entry['file']} does not match its SHA-256 in manifest.json.")
    return pdf_bytes


def existing_demo_ids(filename: str) -> list[UUID]:
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            "SELECT id FROM documents WHERE is_demo AND filename = %s",
            (filename,),
        )
        return [row[0] for row in cursor.fetchall()]


def delete_documents(document_ids: list[UUID]) -> None:
    """Chunks are removed too (ON DELETE CASCADE)."""
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute("DELETE FROM documents WHERE id = ANY(%s)", (document_ids,))


def seed_document(entry: dict) -> int:
    """Process one sample PDF and store it as a demo document. Returns its chunk count."""
    pages = extract_pages(read_verified_pdf(entry))
    document_id = uuid4()

    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO documents (id, filename, file_type, storage_path, is_demo)
            VALUES (%s, %s, %s, %s, true)
            """,
            (document_id, entry["file"], "application/pdf", f"demo_documents/{entry['file']}"),
        )

    try:
        update_document_status(document_id, "processing")
        result = ingest_document(document_id=document_id, pages=pages)
        update_document_status(document_id, "completed")
    except Exception:
        # Never leave a half-processed sample behind.
        delete_documents([document_id])
        raise

    return result["chunk_count"]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--replace", action="store_true", help="Reload samples that are already loaded.")
    args = parser.parse_args(argv)

    for entry in load_manifest():
        existing = existing_demo_ids(entry["file"])
        if existing and not args.replace:
            print(f"Skipped {entry['file']}: already loaded.")
            continue
        if existing:
            delete_documents(existing)

        chunk_count = seed_document(entry)
        print(f"Loaded {entry['file']} ({entry['title']}): {chunk_count} passages.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
