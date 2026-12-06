"""
Who is calling the API.

The frontend signs visitors in with Supabase Auth (accounts, guests, and the
demo) and sends the access token as "Authorization: Bearer <token>". Here the
backend checks that token with Supabase's *public* signing keys (JWKS), so it
needs no secret and makes no network call per request once the keys are cached.
"""

import os
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Annotated
from uuid import UUID

import jwt
from dotenv import load_dotenv
from fastapi import Header, HTTPException

load_dotenv()

DEFAULT_SUPABASE_URL = "http://127.0.0.1:54321"  # `supabase start` (local development)

# Supabase signs user tokens with an asymmetric key (ES256 locally; RS256 is
# also supported). Symmetric "HS256" tokens are refused: accepting them would
# let anyone who learns a shared secret forge tokens.
ALLOWED_ALGORITHMS = ["ES256", "RS256"]
TOKEN_AUDIENCE = "authenticated"

SIGN_IN_REQUIRED_MESSAGE = "Sign in to continue."
INVALID_SESSION_MESSAGE = "Your session is invalid or has expired. Please sign in again."
AUTH_UNAVAILABLE_MESSAGE = "The sign-in service is unavailable. Please try again."


@dataclass(frozen=True)
class CurrentUser:
    """The signed-in user, taken from a verified token."""

    id: UUID
    is_anonymous: bool
    # The verified token itself, so the backend can call Supabase Storage *as
    # this user* (Storage's own rules then limit them to their own files).
    # Hidden from repr so it never ends up in logs or error messages.
    access_token: str = field(default="", repr=False, compare=False)


def supabase_url() -> str:
    return os.getenv("SUPABASE_URL", DEFAULT_SUPABASE_URL).rstrip("/")


def token_issuer() -> str:
    """Supabase Auth puts its own URL in every token's "iss" claim."""
    return f"{supabase_url()}/auth/v1"


@lru_cache(maxsize=4)
def jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    """One cached client per URL; it keeps the downloaded public keys."""
    return jwt.PyJWKClient(jwks_url, cache_keys=True)


def verify_access_token(token: str) -> CurrentUser:
    """
    Check a Supabase access token and return its user.

    Raises HTTPException 401 for any invalid, expired, or forged token, and
    503 if Supabase's public keys can't be downloaded.
    """
    try:
        signing_key = jwks_client(f"{token_issuer()}/.well-known/jwks.json").get_signing_key_from_jwt(
            token
        )
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=ALLOWED_ALGORITHMS,
            audience=TOKEN_AUDIENCE,
            issuer=token_issuer(),
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
        if claims.get("role") != "authenticated":
            raise jwt.InvalidTokenError("Token is not for a signed-in user.")
        return CurrentUser(
            id=UUID(claims["sub"]),
            is_anonymous=claims.get("is_anonymous") is True,
            access_token=token,
        )

    except jwt.PyJWKClientConnectionError:
        raise HTTPException(status_code=503, detail=AUTH_UNAVAILABLE_MESSAGE) from None
    except (jwt.PyJWTError, ValueError):
        # ValueError: "sub" is not a UUID.
        raise HTTPException(
            status_code=401,
            detail=INVALID_SESSION_MESSAGE,
            headers={"WWW-Authenticate": "Bearer"},
        ) from None


def get_current_user(
    authorization: Annotated[str | None, Header()] = None,
) -> CurrentUser:
    """
    FastAPI dependency for routes that need a signed-in user (account, guest,
    or demo). Responds 401 when the token is missing or invalid.
    """
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(
            status_code=401,
            detail=SIGN_IN_REQUIRED_MESSAGE,
            headers={"WWW-Authenticate": "Bearer"},
        )
    return verify_access_token(token.strip())
