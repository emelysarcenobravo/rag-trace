"""
A fake Anthropic Messages API for RagTrace's end-to-end tests.

The backend is started with ANTHROPIC_BASE_URL pointing here, so its real
Claude code path (the official SDK, the prompt, JSON parsing, citation
checks) runs without calling Anthropic, spending credits, or needing a
real API key.

The answer is built from the passage the backend actually retrieved
("[Source 1]" in the prompt), so a passing test also proves that retrieval
found the uploaded document.

Uses only the Python standard library. Listens on 127.0.0.1 only.
Run: python3 fake_anthropic.py [port]   (default 8788)
"""

import json
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# The only key the tests give the backend. Anything else is reported, never stored.
DUMMY_API_KEY = "e2e-dummy-key"

# rag_service.answer_question formats each passage as:
# [Source N]\nDocument: <filename>\nPage: <page>\nContent: <text>
SOURCE_PATTERN = re.compile(
    # Filename and page are one line each; the content runs until the next source.
    r"\[Source 1\]\nDocument: (?P<filename>[^\n]*)\nPage: (?P<page>[^\n]*)\nContent: (?P<content>.*?)(?:\n\n\[Source \d+\]|\Z)",
    re.DOTALL,
)

# What the tests can inspect afterwards (no prompt text, no key values).
received_requests: list[dict] = []


def first_sentence(text: str) -> str:
    """The first sentence of the passage after its title line, without the final period."""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    body = " ".join(lines[1:]) if len(lines) > 1 else " ".join(lines)
    sentence = re.split(r"(?<=[.!?])\s", body, maxsplit=1)[0].rstrip(".")
    # It continues "According to the document, ...", so lowercase its first letter.
    return sentence[:1].lower() + sentence[1:]


def build_reply(request_body: dict) -> dict:
    """A Messages API response whose text is the JSON RagTrace's prompt asks for."""
    prompt = request_body["messages"][0]["content"]
    match = SOURCE_PATTERN.search(prompt)

    if match:
        sentence = first_sentence(match.group("content"))
        result = {"answer": f"According to the document, {sentence} [1].", "citations": [1]}
    else:
        result = {"answer": "The documents do not provide an answer.", "citations": []}

    return {
        "id": "msg_e2e_fake",
        "type": "message",
        "role": "assistant",
        "model": request_body.get("model", "fake"),
        "content": [{"type": "text", "text": json.dumps(result)}],
        "stop_reason": "end_turn",
        "stop_sequence": None,
        "usage": {"input_tokens": 0, "output_tokens": 0},
    }


class FakeAnthropicHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, body: object) -> None:
        payload = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self) -> None:  # noqa: N802 (name required by BaseHTTPRequestHandler)
        if self.path == "/health":
            self._send_json(200, {"status": "ok"})
        elif self.path == "/__requests":
            self._send_json(200, received_requests)
        else:
            self._send_json(404, {"error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        if self.path != "/v1/messages":
            self._send_json(404, {"type": "error", "error": {"type": "not_found_error"}})
            return

        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length) or b"{}")

        received_requests.append(
            {
                "path": self.path,
                "model": body.get("model"),
                # Newer SDKs send the key as "Authorization: Bearer <key>",
                # older ones as "x-api-key: <key>". Accept the dummy either way.
                "used_dummy_key": DUMMY_API_KEY
                in {self.headers.get("x-api-key"), self.headers.get("authorization", "").removeprefix("Bearer ")},
                # Header names only, never values: proves no other credential was sent.
                "auth_headers": sorted(
                    name.lower()
                    for name in self.headers.keys()
                    if name.lower() in {"x-api-key", "authorization"}
                ),
                "has_source_1": "[Source 1]" in body["messages"][0]["content"],
            }
        )
        self._send_json(200, build_reply(body))

    def log_message(self, *_args: object) -> None:
        """Keep test output quiet."""


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8788
    server = ThreadingHTTPServer(("127.0.0.1", port), FakeAnthropicHandler)
    print(f"Fake Anthropic API listening on http://127.0.0.1:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
