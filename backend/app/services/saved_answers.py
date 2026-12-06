"""
Saved answers to the demo's suggested questions, so clicking one costs no
Anthropic credits. Generated once with scripts/generate_demo_answers.py and
stored in demo_documents/saved_answers.json.

Each citation records the source number used in the answer and the chunk it
pointed to. A saved answer is only used when a fresh search returns the same
chunks in the same positions; otherwise Claude answers as usual, so a saved
answer can never cite the wrong passage.
"""

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

SAVED_ANSWERS_PATH = Path(__file__).resolve().parents[2] / "demo_documents" / "saved_answers.json"


@dataclass(frozen=True)
class SavedCitation:
    source: int
    chunk_index: int


@dataclass(frozen=True)
class SavedAnswer:
    answer: str
    citations: tuple[SavedCitation, ...]
    top_k: int


def normalize_question(question: str) -> str:
    """Ignore case and spacing differences."""
    return " ".join(question.split()).casefold()


@lru_cache(maxsize=1)
def _load(path: Path = SAVED_ANSWERS_PATH) -> dict[tuple[str, str], SavedAnswer]:
    if not path.exists():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    return {
        (entry["file"], normalize_question(entry["question"])): SavedAnswer(
            answer=entry["answer"],
            citations=tuple(
                SavedCitation(source=item["source"], chunk_index=item["chunk_index"])
                for item in entry["citations"]
            ),
            top_k=data["top_k"],
        )
        for entry in data["answers"]
    }


def find_saved_answer(filename: str, question: str, top_k: int) -> SavedAnswer | None:
    """The saved answer for this sample and question, if one was saved with the same top_k."""
    saved = _load().get((filename, normalize_question(question)))
    return saved if saved and saved.top_k == top_k else None


def matches_results(saved: SavedAnswer, results: list[dict]) -> bool:
    """True if every citation points to the same chunk in the fresh search results."""
    for citation in saved.citations:
        position = citation.source - 1
        if not 0 <= position < len(results):
            return False
        if results[position]["chunk_index"] != citation.chunk_index:
            return False
    return True
