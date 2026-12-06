"""
The token check (app/core/auth.py), using real ES256-signed tokens made with
a test key instead of Supabase's.
"""

import time
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.auth import token_issuer, verify_access_token
from app.main import app

TEST_KEY = ec.generate_private_key(ec.SECP256R1())
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())
USER_ID = uuid4()
BROWSER_ORIGIN = {"Origin": "http://localhost:5173"}

client = TestClient(app)


def make_token(key=TEST_KEY, algorithm="ES256", **overrides) -> str:
    claims = {
        "sub": str(USER_ID),
        "aud": "authenticated",
        "role": "authenticated",
        "iss": token_issuer(),
        "exp": int(time.time()) + 3600,
        "is_anonymous": False,
        **overrides,
    }
    claims = {name: value for name, value in claims.items() if value is not None}
    return jwt.encode(claims, key, algorithm=algorithm)


@pytest.fixture(autouse=True)
def supabase_public_key():
    """Stand in for Supabase's JWKS endpoint, which publishes TEST_KEY's public half."""
    fake_client = SimpleNamespace(
        get_signing_key_from_jwt=lambda _token: SimpleNamespace(key=TEST_KEY.public_key())
    )
    with patch("app.core.auth.jwks_client", return_value=fake_client):
        yield


def test_valid_token_returns_the_user():
    token = make_token()
    user = verify_access_token(token)

    assert user.id == USER_ID
    assert user.is_anonymous is False
    # Kept so Supabase Storage can be called as this user, but never shown in logs.
    assert user.access_token == token
    assert token not in repr(user)


def test_guest_and_demo_tokens_are_anonymous_users():
    user = verify_access_token(make_token(is_anonymous=True))

    assert user.is_anonymous is True


@pytest.mark.parametrize(
    ("label", "token"),
    [
        ("expired", lambda: make_token(exp=int(time.time()) - 60)),
        ("signed by another key", lambda: make_token(key=OTHER_KEY)),
        ("for another audience", lambda: make_token(aud="someone-else")),
        ("from another issuer", lambda: make_token(iss="https://evil.example/auth/v1")),
        ("not for a signed-in user", lambda: make_token(role="anon")),
        ("without an expiry", lambda: make_token(exp=None)),
        ("with a subject that is not a user id", lambda: make_token(sub="not-a-uuid")),
        # A shared-secret (HS256) token must never be accepted, even if it is
        # signed with something the server might know.
        ("using HS256", lambda: make_token(key="guessable-secret" * 4, algorithm="HS256")),
        ("garbage", lambda: "not.a.token"),
    ],
)
def test_invalid_tokens_are_rejected(label, token):
    with pytest.raises(HTTPException) as caught:
        verify_access_token(token())

    assert caught.value.status_code == 401, label
    assert caught.value.headers == {"WWW-Authenticate": "Bearer"}


def test_unreachable_sign_in_service_is_a_503_not_a_401():
    failing_client = SimpleNamespace(
        get_signing_key_from_jwt=lambda _token: (_ for _ in ()).throw(
            jwt.PyJWKClientConnectionError("down")
        )
    )
    with (
        patch("app.core.auth.jwks_client", return_value=failing_client),
        pytest.raises(HTTPException) as caught,
    ):
        verify_access_token(make_token())

    assert caught.value.status_code == 503


@pytest.mark.real_auth
@pytest.mark.parametrize(
    ("method", "path", "kwargs"),
    [
        ("get", "/documents", {}),
        ("post", "/questions/ask", {"json": {"question": "Why?"}}),
        ("post", "/documents/upload", {"files": {"file": ("a.pdf", b"%PDF-1.7", "application/pdf")}}),
    ],
)
@pytest.mark.parametrize(
    "authorization",
    [None, "Bearer", "Basic dXNlcjpwYXNz", "Bearer not.a.token"],
)
def test_protected_routes_refuse_requests_without_a_valid_token(
    method, path, kwargs, authorization
):
    headers = dict(BROWSER_ORIGIN)
    if authorization is not None:
        headers["Authorization"] = authorization

    response = getattr(client, method)(path, headers=headers, **kwargs)

    assert response.status_code == 401
    # The browser must be able to read the 401, so it needs the CORS header.
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


@pytest.mark.real_auth
def test_protected_route_accepts_a_valid_token():
    with patch("app.api.routes.documents.get_connection") as mock_db:
        cursor = mock_db.return_value.__enter__.return_value.cursor.return_value.__enter__.return_value
        cursor.fetchall.return_value = []
        response = client.get(
            "/documents", headers={"Authorization": f"Bearer {make_token()}"}
        )

    assert response.status_code == 200
    # The list is filtered to this user's documents and the demo documents.
    sql, parameters = cursor.execute.call_args.args
    assert "documents.owner_id = %s OR documents.is_demo" in sql
    assert parameters == (UUID(str(USER_ID)),)


@pytest.mark.real_auth
def test_health_checks_stay_public():
    assert client.get("/health").status_code == 200
