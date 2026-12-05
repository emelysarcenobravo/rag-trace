import json
from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest

from app.services import saved_answers
from app.services.rag_service import answer_question
from app.services.saved_answers import (
    SavedAnswer,
    SavedCitation,
    matches_results,
    normalize_question,
)

SAVED = SavedAnswer(
    answer="Della sells her hair [2].",
    citations=(SavedCitation(source=2, chunk_index=7),),
    top_k=5,
)


def result(chunk_index, content="Text."):
    return {
        "chunk_id": str(uuid4()),
        "document_id": str(uuid4()),
        "filename": "the-gift-of-the-magi.pdf",
        "content": content,
        "page_number": 1,
        "chunk_index": chunk_index,
        "similarity": 0.8,
    }


def test_questions_match_regardless_of_case_and_spacing():
    assert normalize_question("  What does   DELLA sell? ") == normalize_question("what does della sell?")


def test_saved_answers_load_from_the_file_and_require_the_same_top_k(tmp_path):
    path = tmp_path / "saved_answers.json"
    path.write_text(json.dumps({
        "top_k": 5,
        "answers": [{
            "file": "the-gift-of-the-magi.pdf",
            "question": "What does Della sell?",
            "answer": "Her hair [1].",
            "citations": [{"source": 1, "chunk_index": 3}],
        }],
    }))
    loaded = saved_answers._load(path)

    with patch.object(saved_answers, "_load", return_value=loaded):
        found = saved_answers.find_saved_answer("the-gift-of-the-magi.pdf", "what does della SELL?", 5)
        assert found == SavedAnswer("Her hair [1].", (SavedCitation(1, 3),), 5)
        assert saved_answers.find_saved_answer("the-gift-of-the-magi.pdf", "What does Della sell?", 3) is None
        assert saved_answers.find_saved_answer("to-build-a-fire.pdf", "What does Della sell?", 5) is None


def test_a_missing_file_means_no_saved_answers(tmp_path):
    assert saved_answers._load(tmp_path / "missing.json") == {}


def test_citations_must_point_to_the_same_chunks():
    assert matches_results(SAVED, [result(1), result(7)])
    assert not matches_results(SAVED, [result(7), result(1)])  # different position
    assert not matches_results(SAVED, [result(1)])  # source 2 wasn't retrieved


def test_a_matching_saved_answer_is_used_without_calling_claude_or_counting():
    before_generation = MagicMock()
    with (
        patch("app.services.rag_service.search_documents", return_value=[result(1), result(7)]),
        patch("app.services.rag_service.generate_answer") as generate,
    ):
        response = answer_question(
            "What does Della sell?", top_k=5, visible_to=uuid4(),
            saved_answer=SAVED, before_generation=before_generation,
        )

    generate.assert_not_called()
    before_generation.assert_not_called()
    assert response["answer"] == "Della sells her hair [2]."
    assert response["citations"][0]["source"] == 2


def test_claude_answers_when_the_search_results_changed():
    before_generation = MagicMock()
    with (
        patch("app.services.rag_service.search_documents", return_value=[result(4), result(5)]),
        patch(
            "app.services.rag_service.generate_answer",
            return_value={"answer": "Fresh answer [1].", "citations": [1]},
        ) as generate,
    ):
        response = answer_question(
            "What does Della sell?", top_k=5, visible_to=uuid4(),
            saved_answer=SAVED, before_generation=before_generation,
        )

    before_generation.assert_called_once()
    generate.assert_called_once()
    assert response["answer"] == "Fresh answer [1]."


def test_a_refusal_before_generation_stops_the_claude_call():
    class Refused(Exception):
        pass

    with (
        patch("app.services.rag_service.search_documents", return_value=[result(1)]),
        patch("app.services.rag_service.generate_answer") as generate,
        pytest.raises(Refused),
    ):
        answer_question(
            "Why?", top_k=5, visible_to=uuid4(),
            before_generation=MagicMock(side_effect=Refused()),
        )

    generate.assert_not_called()
