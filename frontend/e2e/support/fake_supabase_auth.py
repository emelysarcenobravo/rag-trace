"""
A fake Supabase Auth (and Storage) server for RagTrace's end-to-end tests.

The frontend is started with VITE_SUPABASE_URL pointing here, so the real
@supabase/supabase-js client signs in, signs up, starts guest and demo
sessions, and signs out without touching a real Supabase project.

Implements only what the app uses:
  POST /auth/v1/signup                         (anonymous, or email + password)
  POST /auth/v1/token?grant_type=password|refresh_token
  GET  /auth/v1/user,  PUT /auth/v1/user       (read / update user_metadata)
  POST /auth/v1/logout
  POST|DELETE /storage/v1/object/documents/<user id>/<file>
  GET  /storage/v1/object/authenticated/documents/<user id>/<file>

Storage follows the real bucket's policies (supabase/migrations/
*_account_pdf_storage.sql): only accounts (not guests) can add, read, or
delete files, only in their own folder, and files are never overwritten.
Files are kept in memory. Like hosted Supabase, Storage also needs the
publishable key in an "apikey" header.

Like real Supabase, tokens are signed with an ES256 key, and the public half
is published at /auth/v1/.well-known/jwks.json, so the real backend verifies
them exactly as it verifies Supabase's. The key is generated fresh on every
start and never leaves this process.

Needs PyJWT[crypto] (run it with the backend's virtual environment Python).
Listens on 127.0.0.1 only.
Run: backend/venv/bin/python fake_supabase_auth.py [port]   (default 8789)
"""

import json
import sys
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import jwt
from cryptography.hazmat.primitives.asymmetric import ec

TOKEN_LIFETIME_SECONDS = 3600
PUBLISHABLE_KEY = "e2e-publishable-key"  # Not a secret: a fixed value for tests.
STORAGE_UPLOAD_PREFIX = "/storage/v1/object/documents/"
STORAGE_DOWNLOAD_PREFIX = "/storage/v1/object/authenticated/documents/"
SIGNING_KEY = ec.generate_private_key(ec.SECP256R1())
KEY_ID = "e2e-test-key"

# Set in main(): tokens name this server as their issuer, like Supabase does.
issuer = ""

users_by_id: dict[str, dict] = {}
passwords_by_email: dict[str, tuple[str, str]] = {}  # email -> (password, user id)
user_id_by_token: dict[str, str] = {}  # access and refresh tokens -> user id
stored_files: dict[str, bytes] = {}  # "<user id>/<file>" -> PDF bytes


def public_jwks() -> dict:
    """The public signing key, in the format Supabase publishes (JWKS)."""
    public_jwk = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(SIGNING_KEY.public_key()))
    return {"keys": [{**public_jwk, "kid": KEY_ID, "alg": "ES256", "use": "sig"}]}


def make_jwt(user: dict, expires_at: int) -> str:
    claims = {
        "sub": user["id"],
        "aud": "authenticated",
        "role": "authenticated",
        "iss": issuer,
        "email": user["email"] or "",
        "is_anonymous": user["is_anonymous"],
        "exp": expires_at,
        "iat": int(time.time()),
    }
    return jwt.encode(claims, SIGNING_KEY, algorithm="ES256", headers={"kid": KEY_ID})


def new_user(email: str | None, metadata: dict) -> dict:
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    user = {
        "id": str(uuid.uuid4()),
        "aud": "authenticated",
        "role": "authenticated",
        "email": email,
        "is_anonymous": email is None,
        "user_metadata": metadata,
        "app_metadata": {"provider": "anonymous" if email is None else "email"},
        "identities": [],
        "created_at": now,
        "updated_at": now,
    }
    users_by_id[user["id"]] = user
    return user


def session_for(user: dict) -> dict:
    expires_at = int(time.time()) + TOKEN_LIFETIME_SECONDS
    access_token = make_jwt(user, expires_at)
    refresh_token = uuid.uuid4().hex
    user_id_by_token[access_token] = user["id"]
    user_id_by_token[refresh_token] = user["id"]
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": TOKEN_LIFETIME_SECONDS,
        "expires_at": expires_at,
        "refresh_token": refresh_token,
        "user": user,
    }


def auth_error(status: int, code: str, message: str) -> tuple[int, dict]:
    return status, {"code": status, "error_code": code, "msg": message}


def storage_error(message: str) -> tuple[int, dict]:
    """Real Storage answers 400 for refused or missing files, too."""
    return 400, {"statusCode": "403", "error": "Unauthorized", "message": message}


class FakeSupabaseAuthHandler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: object | None = None) -> None:
        payload = b"" if body is None else json.dumps(body).encode()
        self.send_response(status)
        # The browser app on localhost:5173 calls this server directly.
        self.send_header("Access-Control-Allow-Origin", self.headers.get("Origin") or "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header(
            "Access-Control-Allow-Headers",
            "authorization, apikey, content-type, x-client-info, x-supabase-api-version",
        )
        if body is not None:
            self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _raw_body(self) -> bytes:
        return self.rfile.read(int(self.headers.get("Content-Length", "0")))

    def _json_body(self) -> dict:
        return json.loads(self._raw_body() or b"{}")

    def _storage_file(self, prefix: str) -> str | None:
        """
        The requested "<user id>/<file>", if the caller may use it under the
        bucket's policies: an account, in its own folder, with the publishable key.
        """
        user = self._current_user()
        name = urlparse(self.path).path.removeprefix(prefix)
        if (
            self.headers.get("apikey") != PUBLISHABLE_KEY
            or not user
            or user["is_anonymous"]
            or name.split("/")[0] != user["id"]
            or name.count("/") != 1
        ):
            return None
        return name

    def _current_user(self) -> dict | None:
        token = self.headers.get("Authorization", "").removeprefix("Bearer ")
        user_id = user_id_by_token.get(token)
        return users_by_id.get(user_id) if user_id else None

    def do_OPTIONS(self) -> None:  # noqa: N802 (name required by BaseHTTPRequestHandler)
        self._send(204)

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path == "/health":
            self._send(200, {"status": "ok"})
        elif path == "/auth/v1/.well-known/jwks.json":
            self._send(200, public_jwks())
        elif path == "/auth/v1/user":
            user = self._current_user()
            self._send(*((200, user) if user else auth_error(401, "bad_jwt", "Invalid token")))
        elif path.startswith(STORAGE_DOWNLOAD_PREFIX):
            name = self._storage_file(STORAGE_DOWNLOAD_PREFIX)
            if name is None or name not in stored_files:
                self._send(*storage_error("Object not found"))
                return
            content = stored_files[name]
            self.send_response(200)
            self.send_header("Content-Type", "application/pdf")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)
        else:
            self._send(404, {"msg": "not found"})

    def do_PUT(self) -> None:  # noqa: N802
        if urlparse(self.path).path != "/auth/v1/user":
            self._send(404, {"msg": "not found"})
            return
        user = self._current_user()
        if not user:
            self._send(*auth_error(401, "bad_jwt", "Invalid token"))
            return
        body = self._json_body()
        user["user_metadata"] = {**user["user_metadata"], **body.get("data", {})}
        self._send(200, user)

    def do_DELETE(self) -> None:  # noqa: N802
        name = self._storage_file(STORAGE_UPLOAD_PREFIX)
        if name is None or stored_files.pop(name, None) is None:
            self._send(*storage_error("Object not found"))
            return
        self._send(200, [{"name": name}])

    def do_POST(self) -> None:  # noqa: N802
        url = urlparse(self.path)
        if url.path.startswith(STORAGE_UPLOAD_PREFIX):
            content = self._raw_body()
            name = self._storage_file(STORAGE_UPLOAD_PREFIX)
            if name is None:
                self._send(*storage_error("new row violates row-level security policy"))
            elif name in stored_files:
                self._send(*storage_error("The resource already exists"))
            elif self.headers.get("Content-Type") != "application/pdf":
                self._send(*storage_error("mime type not supported"))
            else:
                stored_files[name] = content
                self._send(200, {"Key": f"documents/{name}"})
            return

        body = self._json_body()

        if url.path == "/auth/v1/signup":
            email = body.get("email")
            if email is None:
                user = new_user(None, body.get("data", {}))
            elif email in passwords_by_email:
                self._send(*auth_error(422, "user_already_exists", "User already registered"))
                return
            else:
                user = new_user(email, body.get("data", {}))
                passwords_by_email[email] = (body.get("password", ""), user["id"])
            self._send(200, session_for(user))

        elif url.path == "/auth/v1/token":
            grant_type = parse_qs(url.query).get("grant_type", [""])[0]
            if grant_type == "password":
                saved = passwords_by_email.get(body.get("email", ""))
                if not saved or saved[0] != body.get("password"):
                    self._send(*auth_error(400, "invalid_credentials", "Invalid login credentials"))
                    return
                self._send(200, session_for(users_by_id[saved[1]]))
            elif grant_type == "refresh_token":
                user_id = user_id_by_token.get(body.get("refresh_token", ""))
                if not user_id:
                    self._send(*auth_error(400, "refresh_token_not_found", "Invalid Refresh Token"))
                    return
                self._send(200, session_for(users_by_id[user_id]))
            else:
                self._send(*auth_error(400, "validation_failed", "Unsupported grant type"))

        elif url.path == "/auth/v1/logout":
            self._send(204)

        else:
            self._send(404, {"msg": "not found"})

    def log_message(self, *_args: object) -> None:
        """Keep test output quiet."""


def main() -> None:
    global issuer
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8789
    issuer = f"http://127.0.0.1:{port}/auth/v1"
    server = ThreadingHTTPServer(("127.0.0.1", port), FakeSupabaseAuthHandler)
    print(f"Fake Supabase Auth listening on http://127.0.0.1:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
