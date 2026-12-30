"""
Retrieval benchmark: how often search finds the passages that answer a question.

Each question in the dataset names its evidence as a short exact quote from a
document, not as a chunk id. Chunk ids change every time documents are
re-processed, so labels tied to them break as soon as the chunk size or the
embedding model changes, which is exactly what this benchmark is for. A
search result counts as evidence when it comes from the named document and
contains the quote.

Questions the documents can't answer have no evidence. For those, the
benchmark records the similarity of the best search result, to show whether
a minimum score could tell them apart from answerable questions.

This module does no database or model work itself: it takes a `search`
function, so it can be tested with a fake one. scripts/run_benchmark.py runs
it against the real search.
"""

import json
import math
import re
import time
from collections.abc import Callable, Iterable
from pathlib import Path

DEFAULT_K_VALUES = (1, 3, 5, 10)
DEFAULT_THRESHOLDS = (0.20, 0.25, 0.30, 0.35, 0.40, 0.45, 0.50, 0.55, 0.60)
LANGUAGES = ("en", "es")
# Short quotes fit inside one chunk; long ones are more likely to be split
# across two, which would count a correct result as a miss.
MAX_QUOTE_WORDS = 40

SearchFunction = Callable[[str, int], list[dict]]


class DatasetError(ValueError):
    """The benchmark dataset is malformed."""


def normalize(text: str) -> str:
    """Lowercase, and treat any run of spaces, line breaks or punctuation as one space."""
    return " ".join(re.findall(r"\w+", text.casefold()))


def load_dataset(path: Path) -> list[dict]:
    """Read and validate a benchmark dataset file."""
    data = json.loads(path.read_text(encoding="utf-8"))
    questions = data["questions"] if isinstance(data, dict) else data
    validate_dataset(questions)
    return questions


def validate_dataset(questions: list[dict]) -> None:
    if not questions:
        raise DatasetError("The dataset has no questions.")

    seen_ids = set()
    for question in questions:
        question_id = question.get("id")
        if not question_id or question_id in seen_ids:
            raise DatasetError(f"Missing or repeated question id: {question_id!r}")
        seen_ids.add(question_id)

        if question.get("language") not in LANGUAGES:
            raise DatasetError(f"{question_id}: language must be one of {LANGUAGES}.")
        if not str(question.get("question", "")).strip():
            raise DatasetError(f"{question_id}: the question is empty.")

        evidence = question.get("evidence", [])
        if question.get("answerable") is True:
            if not evidence:
                raise DatasetError(f"{question_id}: answerable questions need evidence.")
        elif question.get("answerable") is False:
            if evidence:
                raise DatasetError(f"{question_id}: unanswerable questions can't have evidence.")
        else:
            raise DatasetError(f"{question_id}: answerable must be true or false.")

        for item in evidence:
            if not item.get("document") or not normalize(item.get("quote", "")):
                raise DatasetError(f"{question_id}: each evidence item needs a document and a quote.")
            if len(normalize(item["quote"]).split()) > MAX_QUOTE_WORDS:
                raise DatasetError(f"{question_id}: quote longer than {MAX_QUOTE_WORDS} words.")


def contains_evidence(result: dict, evidence: dict) -> bool:
    return result["filename"] == evidence["document"] and normalize(evidence["quote"]) in normalize(
        result["content"]
    )


def evidence_ranks(results: list[dict], evidence: list[dict]) -> list[int | None]:
    """For each evidence item, the 1-based rank of the first result containing it, or None."""
    ranks = []
    for item in evidence:
        rank = next(
            (position for position, result in enumerate(results, start=1) if contains_evidence(result, item)),
            None,
        )
        ranks.append(rank)
    return ranks


def recall_at_k(ranks: list[int | None], k: int) -> float:
    """Share of a question's evidence found in the top k results."""
    return sum(rank is not None and rank <= k for rank in ranks) / len(ranks)


def reciprocal_rank(ranks: list[int | None]) -> float:
    """1 / rank of the first evidence found (0 if none was found)."""
    found = [rank for rank in ranks if rank is not None]
    return 1 / min(found) if found else 0.0


def percentile(values: list[float], fraction: float) -> float:
    """Nearest-rank percentile (e.g. fraction=0.95 for p95)."""
    if not values:
        return 0.0
    ordered = sorted(values)
    return ordered[max(0, math.ceil(fraction * len(ordered)) - 1)]


def unfindable_evidence(questions: list[dict], passages: Iterable[dict]) -> list[str]:
    """
    Evidence quotes that appear in no passage of the library at all.

    These are dataset mistakes, or quotes the current chunking splits across
    two passages; either way search can't find them, so they're reported.
    """
    passages = list(passages)
    missing = []
    for question in questions:
        for item in question.get("evidence", []):
            if not any(contains_evidence(passage, item) for passage in passages):
                missing.append(f"{question['id']}: {item['document']}: {item['quote'][:60]!r}")
    return missing


def run_benchmark(
    questions: list[dict],
    search: SearchFunction,
    *,
    k_values: tuple[int, ...] = DEFAULT_K_VALUES,
    thresholds: tuple[float, ...] = DEFAULT_THRESHOLDS,
) -> dict:
    """Search every question once and score the results."""
    validate_dataset(questions)
    top_k = max(k_values)

    rows = []
    for question in questions:
        started = time.perf_counter()
        results = search(question["question"], top_k)
        seconds = time.perf_counter() - started

        row = {
            "id": question["id"],
            "language": question["language"],
            "answerable": question["answerable"],
            "seconds": seconds,
            "top_similarity": results[0]["similarity"] if results else 0.0,
            "retrieved": [
                {"filename": result["filename"], "page_number": result.get("page_number")} for result in results
            ],
        }
        if question["answerable"]:
            row["ranks"] = evidence_ranks(results, question["evidence"])
        rows.append(row)

    return {
        "questions": len(rows),
        "k_values": list(k_values),
        "overall": summarize(rows, k_values, thresholds),
        "by_language": {
            language: summarize([row for row in rows if row["language"] == language], k_values, thresholds)
            for language in LANGUAGES
            if any(row["language"] == language for row in rows)
        },
        "rows": rows,
    }


def summarize(rows: list[dict], k_values: tuple[int, ...], thresholds: tuple[float, ...]) -> dict:
    answerable = [row for row in rows if row["answerable"]]
    unanswerable = [row for row in rows if not row["answerable"]]

    summary = {
        "answerable": len(answerable),
        "unanswerable": len(unanswerable),
        "p50_seconds": percentile([row["seconds"] for row in rows], 0.50),
        "p95_seconds": percentile([row["seconds"] for row in rows], 0.95),
    }

    if answerable:
        summary["recall_at_k"] = {
            str(k): sum(recall_at_k(row["ranks"], k) for row in answerable) / len(answerable) for k in k_values
        }
        summary["mrr"] = sum(reciprocal_rank(row["ranks"]) for row in answerable) / len(answerable)
        summary["mean_top_similarity_answerable"] = sum(row["top_similarity"] for row in answerable) / len(
            answerable
        )

    if unanswerable:
        summary["mean_top_similarity_unanswerable"] = sum(row["top_similarity"] for row in unanswerable) / len(
            unanswerable
        )

    # What a "refuse when the best match is below t" rule would do.
    summary["thresholds"] = [
        {
            "threshold": threshold,
            # Unanswerable questions correctly refused.
            "refused_unanswerable": (
                sum(row["top_similarity"] < threshold for row in unanswerable) / len(unanswerable)
                if unanswerable
                else None
            ),
            # Answerable questions wrongly refused.
            "refused_answerable": (
                sum(row["top_similarity"] < threshold for row in answerable) / len(answerable)
                if answerable
                else None
            ),
        }
        for threshold in thresholds
    ]
    return summary


def _percent(value: float | None) -> str:
    return "n/a" if value is None else f"{value * 100:.1f}%"


def format_report(report: dict, title: str) -> str:
    """A Markdown summary of a benchmark run."""
    k_values = report["k_values"]
    groups = [("All", report["overall"])] + [
        ({"en": "English", "es": "Spanish"}[language], summary) for language, summary in report["by_language"].items()
    ]

    lines = [f"## {title}", "", f"{report['questions']} questions.", ""]
    header = ["Questions", "Answerable", "Unanswerable"] + [f"Recall@{k}" for k in k_values]
    header += ["MRR", "p95 search time"]
    lines.append("| " + " | ".join(header) + " |")
    lines.append("|" + "---|" * len(header))
    for name, summary in groups:
        recall = summary.get("recall_at_k", {})
        cells = [name, str(summary["answerable"]), str(summary["unanswerable"])]
        cells += [_percent(recall.get(str(k))) for k in k_values]
        cells += [f"{summary['mrr']:.3f}" if "mrr" in summary else "n/a", f"{summary['p95_seconds'] * 1000:.0f} ms"]
        lines.append("| " + " | ".join(cells) + " |")

    overall = report["overall"]
    lines += [
        "",
        (
            "Best-match similarity: "
            f"{overall.get('mean_top_similarity_answerable', 0):.3f} on average for answerable questions, "
            f"{overall.get('mean_top_similarity_unanswerable', 0):.3f} for unanswerable ones."
        ),
        "",
        "| Refuse below | Unanswerable refused (good) | Answerable refused (bad) |",
        "|---|---|---|",
    ]
    for row in overall["thresholds"]:
        lines.append(
            f"| {row['threshold']:.2f} | {_percent(row['refused_unanswerable'])} | {_percent(row['refused_answerable'])} |"
        )
    return "\n".join(lines) + "\n"
