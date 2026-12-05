"""
A fake Supabase Auth server for RagTrace's end-to-end tests.

The frontend is started with VITE_SUPABASE_URL pointing here, so the real
@supabase/supabase-js client signs in, signs up, starts guest and demo
sessions, and signs out without touching a real Supabase project.

Implements only what the app uses:
  POST /auth/v1/signup                         (anonymous, or email + password)
  POST /auth/v1/token?grant_type=password|refresh_token
  GET  /auth/v1/user,  PUT /auth/v1/user       (read / update user_metadata)
  POST /auth/v1/logout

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
SIGNING_KEY = ec.generate_private_key(ec.SECP256R1())
KEY_ID = "e2e-test-key"

# Set in main(): tokens name this server as their issuer, like Supabase does.
issuer = ""

users_by_id: dict[str, dict] = {}
passwords_by_email: dict[str, tuple[str, str]] = {}  # email -> (password, user id)
user_id_by_token: dict[str, str] = {}  # access and refresh tokens -> user id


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


class FakeSupabaseAuthHandler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: object | None = None) -> None:
        payload = b"" if body is None else json.dumps(body).encode()
        self.send_response(status)
        # The browser app on localhost:5173 calls this server directly.
        self.send_header("Access-Control-Allow-Origin", self.headers.get("Origin") or "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
        self.send_header(
            "Access-Control-Allow-Headers",
            "authorization, apikey, content-type, x-client-info, x-supabase-api-version",
        )
        if body is not None:
            self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        return json.loads(self.rfile.read(length) or b"{}")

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

    def do_POST(self) -> None:  # noqa: N802
        url = urlparse(self.path)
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
