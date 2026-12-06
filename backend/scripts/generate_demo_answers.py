"""
Generate saved answers for the demo's suggested questions.

Asks Claude each suggested question in demo_documents/manifest.json (about
the sample it belongs to), the same way the app does, and saves the answers
to demo_documents/saved_answers.json. Afterwards, clicking a suggested
question costs no Anthropic credits.

Needs the samples loaded (python -m scripts.seed_demo) and a real Claude
configuration (ANTHROPIC_API_KEY, ANTHROPIC_MODEL; fake answers off).
Run from the backend/ directory:

    python -m scripts.generate_demo_answers          # preview: lists the questions
    python -m scripts.generate_demo_answers --yes    # calls Claude and saves
"""

import argparse
import json
import os
from datetime import UTC, datetime
from uuid import uuid4

from app.api.routes.questions import QuestionRequest
from app.db.database import get_connection
from app.services.answer_generation import fake_answers_enabled
from app.services.rag_service import answer_question
from app.services.saved_answers import SAVED_ANSWERS_PATH
from scripts.seed_demo import existing_demo_ids, load_manifest

# The app sends no top_k, so the API's default is what visitors get.
APP_TOP_K = QuestionRequest.model_fields["top_k"].default


def chunk_indexes(chunk_ids: list[str]) -> dict[str, int]:
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            "SELECT id::text, chunk_index FROM document_chunks WHERE id::text = ANY(%s)",
            (chunk_ids,),
        )
        return dict(cursor.fetchall())


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--yes", action="store_true", help="Call Claude and save the answers.")
    args = parser.parse_args(argv)

    questions = [
        (entry, question) for entry in load_manifest() for question in entry["example_questions"]
    ]
    print(f"{len(questions)} suggested questions:")
    for entry, question in questions:
        print(f"  - {question}  ({entry['title']})")

    if not args.yes:
        print("Preview only. Run again with --yes to ask Claude (about 1 cent with Haiku) and save.")
        return 0
    if fake_answers_enabled():
        raise SystemExit("RAGTRACE_FAKE_ANSWERS is on. Turn it off so real answers are saved.")

    answers = []
    for entry, question in questions:
        document_ids = existing_demo_ids(entry["file"])
        if len(document_ids) != 1:
            raise SystemExit(f"Load the samples first (python -m scripts.seed_demo): {entry['file']}")

        response = answer_question(
            question=question,
            top_k=APP_TOP_K,
            document_id=document_ids[0],
            # Demo documents are visible to everyone, so any user id works.
            visible_to=uuid4(),
        )
        indexes = chunk_indexes([citation["chunk_id"] for citation in response["citations"]])
        answers.append(
            {
                "file": entry["file"],
                "question": question,
                "answer": response["answer"],
                "citations": [
                    {"source": citation["source"], "chunk_index": indexes[citation["chunk_id"]]}
                    for citation in response["citations"]
                ],
            }
        )
        print(f"Saved: {question}")

    SAVED_ANSWERS_PATH.write_text(
        json.dumps(
            {
                "generated_at": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "model": os.getenv("ANTHROPIC_MODEL"),
                "top_k": APP_TOP_K,
                "answers": answers,
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(answers)} answers to {SAVED_ANSWERS_PATH.name}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
