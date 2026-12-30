"""
Run the retrieval benchmark against the real search and save the results.

It searches as a brand-new visitor would: only the shared library (the
documents loaded by scripts/seed_demo.py), never anyone's uploads. Load the
library into the database first.

Run from the backend/ directory (with the virtual environment active):

    python -m scripts.run_benchmark --dataset benchmark/questions.json --name baseline

The results are written to docs/benchmarks/<name>.json and <name>.md, with the
settings that produced them (chunk size, embedding model, commit), so runs
before and after a change can be compared.
"""

import argparse
import json
import subprocess
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from app.db.database import get_connection
from app.services import chunking, embeddings
from app.services.benchmark import (
    format_report,
    load_dataset,
    run_benchmark,
    unfindable_evidence,
)
from app.services.semantic_search import search_documents

REPOSITORY = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT_DIRECTORY = REPOSITORY / "docs" / "benchmarks"


def shared_library_passages() -> list[dict]:
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT documents.filename, document_chunks.content
            FROM document_chunks
            JOIN documents ON documents.id = document_chunks.document_id
            WHERE documents.is_demo
            """
        )
        return [{"filename": row[0], "content": row[1]} for row in cursor.fetchall()]


def current_commit() -> str | None:
    try:
        return subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True, check=True, cwd=REPOSITORY
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return None


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--dataset", type=Path, required=True, help="Benchmark questions (JSON).")
    parser.add_argument("--name", required=True, help="Name of this run, e.g. baseline or chunk-200.")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIRECTORY)
    args = parser.parse_args(argv)

    questions = load_dataset(args.dataset)

    passages = shared_library_passages()
    if not passages:
        raise SystemExit("The shared library is empty. Load it first: python -m scripts.seed_demo")

    # Loading the model takes seconds; do it before timing any search.
    embeddings.generate_embeddings(["warm up"])

    # A visitor id nobody owns documents under: the search sees only the shared library.
    visitor = uuid4()
    report = run_benchmark(questions, lambda query, top_k: search_documents(query, top_k, visible_to=visitor))

    report["run"] = {
        "name": args.name,
        "dataset": str(args.dataset),
        "date": datetime.now(UTC).isoformat(timespec="seconds"),
        "commit": current_commit(),
        "embedding_model": embeddings.MODEL_NAME,
        "chunk_size_tokens": chunking.CHUNK_SIZE,
        "chunk_overlap_tokens": chunking.CHUNK_OVERLAP,
        "library_passages": len(passages),
    }
    missing = unfindable_evidence(questions, passages)
    report["unfindable_evidence"] = missing

    markdown = format_report(report, f"Benchmark: {args.name}")
    settings = report["run"]
    markdown += (
        f"\nSettings: {settings['embedding_model']}, {settings['chunk_size_tokens']}-token passages "
        f"with {settings['chunk_overlap_tokens']}-token overlap, {settings['library_passages']} passages, "
        f"commit {settings['commit']}.\n"
    )
    if missing:
        markdown += f"\n{len(missing)} evidence quotes are in no passage (split across passages, or a dataset error).\n"

    args.output_dir.mkdir(parents=True, exist_ok=True)
    (args.output_dir / f"{args.name}.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    (args.output_dir / f"{args.name}.md").write_text(markdown, encoding="utf-8")

    print(markdown)
    for line in missing:
        print(f"  not in any passage: {line}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
