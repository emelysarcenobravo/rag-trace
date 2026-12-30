import json

import pytest

from app.services.benchmark import (
    DatasetError,
    evidence_ranks,
    format_report,
    load_dataset,
    normalize,
    percentile,
    recall_at_k,
    reciprocal_rank,
    run_benchmark,
    unfindable_evidence,
    validate_dataset,
)

ORDINANCE = "rent-ordinance.pdf"


def passage(content, filename=ORDINANCE, similarity=0.5, page_number=1):
    return {"filename": filename, "content": content, "similarity": similarity, "page_number": page_number}


def answerable(question_id="en-1", language="en", quote="just cause", document=ORDINANCE):
    return {
        "id": question_id,
        "language": language,
        "question": "Can my landlord evict me?",
        "answerable": True,
        "evidence": [{"document": document, "quote": quote}],
    }


def unanswerable(question_id="en-2", language="en"):
    return {
        "id": question_id,
        "language": language,
        "question": "What is the capital of France?",
        "answerable": False,
        "evidence": [],
    }


def test_normalize_ignores_case_spacing_and_punctuation():
    assert normalize("Section 37.9(a)(1):\n  Just   CAUSE") == "section 37 9 a 1 just cause"


def test_evidence_must_match_document_and_quote():
    results = [
        passage("Nothing relevant here."),
        passage("A landlord needs JUST\ncause to evict.", filename="other.pdf"),
        passage("A landlord needs just cause to evict."),
    ]

    assert evidence_ranks(results, [{"document": ORDINANCE, "quote": "just cause"}]) == [3]
    assert evidence_ranks(results, [{"document": ORDINANCE, "quote": "rent increase"}]) == [None]


def test_recall_and_reciprocal_rank():
    assert recall_at_k([1, None], 5) == 0.5
    assert recall_at_k([3, 7], 5) == 0.5
    assert recall_at_k([3, 7], 10) == 1.0
    assert reciprocal_rank([4, 2]) == 0.5
    assert reciprocal_rank([None]) == 0.0


def test_percentile_uses_nearest_rank():
    values = [float(value) for value in range(1, 21)]
    assert percentile(values, 0.95) == 19.0
    assert percentile(values, 0.50) == 10.0
    assert percentile([], 0.95) == 0.0


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"language": "fr"}, "language"),
        ({"question": " "}, "empty"),
        ({"evidence": []}, "need evidence"),
        ({"answerable": "yes"}, "true or false"),
        ({"evidence": [{"document": ORDINANCE, "quote": "word " * 41}]}, "longer than"),
        ({"evidence": [{"document": "", "quote": "just cause"}]}, "document and a quote"),
    ],
)
def test_validate_dataset_rejects_bad_questions(change, message):
    with pytest.raises(DatasetError, match=message):
        validate_dataset([answerable() | change])


def test_validate_dataset_rejects_repeated_ids_and_evidence_on_unanswerable():
    with pytest.raises(DatasetError, match="repeated"):
        validate_dataset([answerable("q"), unanswerable("q")])
    with pytest.raises(DatasetError, match="can't have evidence"):
        validate_dataset([unanswerable() | {"evidence": [{"document": ORDINANCE, "quote": "x"}]}])
    with pytest.raises(DatasetError, match="no questions"):
        validate_dataset([])


def test_load_dataset_accepts_an_object_with_questions(tmp_path):
    path = tmp_path / "questions.json"
    path.write_text(json.dumps({"version": 1, "questions": [answerable()]}), encoding="utf-8")

    assert load_dataset(path) == [answerable()]


def test_run_benchmark_scores_each_language_and_thresholds():
    questions = [
        answerable("en-1", "en", quote="just cause"),
        answerable("es-1", "es", quote="rent increase"),
        unanswerable("en-2", "en"),
    ]
    library = {
        "en-1": [passage("Landlords need just cause.", similarity=0.7)],
        "es-1": [passage("Unrelated.", similarity=0.45), passage("A rent increase notice.", similarity=0.4)],
        "en-2": [passage("Unrelated.", similarity=0.2)],
    }
    by_question = {question["question"] + question["id"]: question["id"] for question in questions}
    for question in questions:
        question["question"] = question["question"] + question["id"]

    report = run_benchmark(
        questions,
        lambda query, top_k: library[by_question[query]][:top_k],
        k_values=(1, 5),
        thresholds=(0.3, 0.5),
    )

    overall = report["overall"]
    assert overall["recall_at_k"] == {"1": 0.5, "5": 1.0}
    assert overall["mrr"] == pytest.approx((1 + 0.5) / 2)
    assert report["by_language"]["en"]["recall_at_k"]["1"] == 1.0
    assert report["by_language"]["es"]["recall_at_k"]["1"] == 0.0
    assert overall["thresholds"] == [
        {"threshold": 0.3, "refused_unanswerable": 1.0, "refused_answerable": 0.0},
        {"threshold": 0.5, "refused_unanswerable": 1.0, "refused_answerable": 0.5},
    ]
    # Only the retrieved file names and pages are kept, not the passage text.
    assert report["rows"][1]["retrieved"] == [
        {"filename": ORDINANCE, "page_number": 1},
        {"filename": ORDINANCE, "page_number": 1},
    ]

    markdown = format_report(report, "Test run")
    assert "| All | 2 | 1 | 50.0% | 100.0% | 0.750 |" in markdown
    assert "| Spanish | 1 | 0 | 0.0% | 100.0% | 0.500 |" in markdown


def test_unfindable_evidence_lists_quotes_in_no_passage():
    questions = [answerable("en-1", quote="just cause"), answerable("en-3", quote="missing words")]
    passages = [passage("Landlords need just cause."), passage("missing words", filename="other.pdf")]

    missing = unfindable_evidence(questions, passages)

    assert len(missing) == 1
    assert missing[0].startswith("en-3:")
