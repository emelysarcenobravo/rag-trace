"""
The demo workspace's sample documents: the files match the manifest, follow
the content policy (public domain, under 10 MB, no images), and the API
serves their credits.
"""

import hashlib
import json
from pathlib import Path

import fitz
import pytest
from fastapi.testclient import TestClient

from app.main import app
from scripts.build_demo_pdfs import words

DEMO_DIRECTORY = Path(__file__).resolve().parents[1] / "demo_documents"
MANIFEST = json.loads((DEMO_DIRECTORY / "manifest.json").read_text(encoding="utf-8"))
DOCUMENTS = MANIFEST["documents"]
MAX_UPLOAD_BYTES = 10 * 1024 * 1024

client = TestClient(app)


def test_there_are_five_samples_with_unique_files():
    files = [entry["file"] for entry in DOCUMENTS]
    assert len(files) == 5
    assert len(set(files)) == 5


@pytest.mark.parametrize("entry", DOCUMENTS, ids=lambda entry: entry["file"])
class TestSampleDocument:
    def test_manifest_records_its_sources(self, entry):
        for field in ("title", "genre", "kind", "language", "first_published",
                      "annotations", "illustrations", "changes", "example_questions"):
            assert entry[field], field
        assert entry["translation"] is None  # all written in English
        assert entry["author"]["name"]
        source = entry["source"]
        assert source["url"].startswith("https://")
        assert source["catalog_url"].startswith("https://")
        assert source["retrieved"] == "2026-12-05"
        assert source["edition"]
        assert entry["copyright"]["us"].startswith("Public domain")
        assert entry["copyright"]["worldwide"].startswith("Public domain")

    def test_authors_died_more_than_100_years_ago_or_waived_rights(self, entry):
        died = entry["author"]["died"]
        if died is None:
            assert "CC0" in entry["copyright"]["worldwide"]
        else:
            assert died <= 1926

    def test_pdf_matches_the_manifest_and_policy(self, entry):
        pdf_bytes = (DEMO_DIRECTORY / entry["file"]).read_bytes()

        assert pdf_bytes.startswith(b"%PDF-")
        assert len(pdf_bytes) == entry["pdf"]["bytes"] < MAX_UPLOAD_BYTES
        assert hashlib.sha256(pdf_bytes).hexdigest() == entry["pdf"]["sha256"]

        document = fitz.open(stream=pdf_bytes, filetype="pdf")
        assert document.page_count == entry["pdf"]["pages"]
        assert not any(page.get_images() for page in document), "PDF must contain no images"

    def test_pdf_text_is_exactly_the_source_text(self, entry):
        source_text = (DEMO_DIRECTORY / "text" / entry["source_text_file"]).read_text(encoding="utf-8")
        document = fitz.open(DEMO_DIRECTORY / entry["file"])
        pdf_text = "\n".join(page.get_text() for page in document)

        assert words(pdf_text) == words(source_text)
        assert len(words(source_text)) == entry["pdf"]["words"]


def test_samples_endpoint_serves_credits_and_example_questions():
    response = client.get("/demo/samples")

    assert response.status_code == 200
    samples = response.json()
    assert [sample["filename"] for sample in samples] == [entry["file"] for entry in DOCUMENTS]
    first = samples[0]
    assert first["title"] == "The Way to Wealth"
    assert first["author"] == "Benjamin Franklin"
    assert first["genre"] == "Essay (personal finance and thrift)"
    assert first["source_url"] == "https://www.gutenberg.org/ebooks/35508"
    assert len(first["example_questions"]) == 2


@pytest.mark.real_auth
def test_samples_endpoint_requires_sign_in():
    assert client.get("/demo/samples").status_code == 401
