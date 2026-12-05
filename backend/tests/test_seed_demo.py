from unittest.mock import patch

import pytest

from scripts import seed_demo


def test_skips_samples_that_are_already_loaded(capsys):
    with (
        patch.object(seed_demo, "existing_demo_ids", return_value=["existing-id"]),
        patch.object(seed_demo, "seed_document") as seed_document,
        patch.object(seed_demo, "delete_documents") as delete_documents,
    ):
        seed_demo.main([])

    seed_document.assert_not_called()
    delete_documents.assert_not_called()
    assert capsys.readouterr().out.count("already loaded") == 5


def test_replace_reloads_every_sample():
    with (
        patch.object(seed_demo, "existing_demo_ids", return_value=["existing-id"]),
        patch.object(seed_demo, "seed_document", return_value=3) as seed_document,
        patch.object(seed_demo, "delete_documents") as delete_documents,
    ):
        seed_demo.main(["--replace"])

    assert seed_document.call_count == 5
    assert delete_documents.call_count == 5


def test_refuses_a_pdf_that_does_not_match_the_manifest():
    entry = {**seed_demo.load_manifest()[0], "pdf": {"sha256": "0" * 64}}

    with pytest.raises(SystemExit, match="does not match its SHA-256"):
        seed_demo.read_verified_pdf(entry)
