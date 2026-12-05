"""
Build the demo workspace's text-only PDFs from verified public-domain text.

    python -m scripts.build_demo_pdfs

The source texts are in demo_documents/text/ (only the authors' words,
extracted from the sources listed in demo_documents/manifest.json).
Each PDF holds exactly the source text, laid out on letter-size pages, with
no images. After writing a PDF, its text is extracted again and compared
word for word with the source, so a layout bug can never change the words.
Where each text came from is recorded in demo_documents/manifest.json.
"""

import textwrap
from pathlib import Path

import fitz

DEMO_DIRECTORY = Path(__file__).resolve().parents[1] / "demo_documents"

PAGE_WIDTH, PAGE_HEIGHT = fitz.paper_size("letter")
MARGIN = 72
FONT_SIZE = 11
LINE_HEIGHT = FONT_SIZE * 1.45
WRAP_COLUMNS = 88


def wrap(text: str) -> list[str]:
    """Wrap each paragraph to the page width; blank lines separate paragraphs."""
    lines: list[str] = []
    for paragraph in text.split("\n\n"):
        for source_line in paragraph.split("\n"):
            lines.extend(textwrap.wrap(source_line, WRAP_COLUMNS) or [""])
        lines.append("")
    return lines


def build_pdf(text: str, title: str, author: str) -> bytes:
    document = fitz.open()
    # A Font object with a TextWriter keeps full Unicode (em dashes, curly
    # quotes). The simpler page.insert_text() with "helv" only covers Latin-1
    # and would silently turn "—" into "·".
    font = fitz.Font("helv")
    lines_per_page = int((PAGE_HEIGHT - 2 * MARGIN) // LINE_HEIGHT)
    lines = wrap(text)

    for start in range(0, len(lines), lines_per_page):
        page = document.new_page(width=PAGE_WIDTH, height=PAGE_HEIGHT)
        writer = fitz.TextWriter(page.rect)
        y = MARGIN + FONT_SIZE
        for line in lines[start : start + lines_per_page]:
            if line:
                writer.append((MARGIN, y), line, font=font, fontsize=FONT_SIZE)
            y += LINE_HEIGHT
        writer.write_text(page)

    document.set_metadata({"title": title, "author": author, "producer": "", "creator": ""})
    return document.tobytes(garbage=4, deflate=True)


def words(text: str) -> list[str]:
    return text.split()


def check_pdf(pdf_bytes: bytes, source_text: str) -> None:
    """Same words, in the same order, and no images."""
    document = fitz.open(stream=pdf_bytes, filetype="pdf")
    extracted = "\n".join(page.get_text() for page in document)
    if words(extracted) != words(source_text):
        raise SystemExit("The PDF's text differs from the source text.")
    if any(page.get_images() for page in document):
        raise SystemExit("The PDF contains images.")


def main() -> None:
    import hashlib
    import json

    manifest = json.loads((DEMO_DIRECTORY / "manifest.json").read_text(encoding="utf-8"))
    for entry in manifest["documents"]:
        text = (DEMO_DIRECTORY / "text" / entry["source_text_file"]).read_text(encoding="utf-8")
        pdf = build_pdf(text, entry["title"], entry["author"]["name"])
        check_pdf(pdf, text)
        (DEMO_DIRECTORY / entry["file"]).write_bytes(pdf)
        entry["pdf"] = {
            "bytes": len(pdf),
            "pages": fitz.open(stream=pdf, filetype="pdf").page_count,
            "sha256": hashlib.sha256(pdf).hexdigest(),
            "words": len(words(text)),
        }
        print(f"{entry['file']}: {len(pdf):,} bytes, text verified, no images")

    (DEMO_DIRECTORY / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
