"""
Information about the demo workspace's public-domain sample documents,
read from demo_documents/manifest.json (the single source of truth).
"""

import json
from functools import lru_cache
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.auth import CurrentUser, get_current_user

router = APIRouter()

MANIFEST_PATH = Path(__file__).resolve().parents[3] / "demo_documents" / "manifest.json"


class SampleDocument(BaseModel):
    """A sample document's credits and suggested questions."""

    filename: str
    title: str
    author: str
    genre: str
    first_published: str
    source_url: str
    example_questions: list[str]


@lru_cache(maxsize=1)
def load_samples() -> list[SampleDocument]:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    return [
        SampleDocument(
            filename=entry["file"],
            title=entry["title"],
            author=entry["author"]["name"],
            genre=entry["genre"],
            first_published=entry["first_published"],
            source_url=entry["source"]["catalog_url"],
            example_questions=entry["example_questions"],
        )
        for entry in manifest["documents"]
    ]


@router.get("/samples", response_model=list[SampleDocument])
def list_samples(
    _user: Annotated[CurrentUser, Depends(get_current_user)],
) -> list[SampleDocument]:
    """The sample documents' credits and example questions."""
    return load_samples()
