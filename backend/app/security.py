"""Password hashing (Argon2id), opaque token handling and IP hashing."""
from __future__ import annotations

import hashlib
import hmac
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from .config import get_settings

settings = get_settings()

# Argon2id with library defaults (sane, memory-hard parameters).
_hasher = PasswordHasher()

# A fixed valid hash used to equalise timing when the user does not exist,
# preventing username enumeration via response-time differences.
_DUMMY_HASH = _hasher.hash("timing-equalization-placeholder")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    """Return True only if a real hash was supplied and the password matches.

    Always performs an Argon2 verification (against a dummy hash when no user
    exists) so the work done is constant regardless of account existence.
    """
    target = password_hash if password_hash is not None else _DUMMY_HASH
    try:
        _hasher.verify(target, password)
    except (VerifyMismatchError, InvalidHashError):
        return False
    return password_hash is not None


def needs_rehash(password_hash: str) -> bool:
    return _hasher.check_needs_rehash(password_hash)


def generate_token() -> str:
    """A cryptographically strong, URL-safe opaque token (~256 bits)."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    """SHA-256 of a session token. Only the hash is stored server-side."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def hash_ip(ip: str | None) -> str | None:
    """Keyed hash of a client IP — lets us correlate abuse without storing PII."""
    if not ip:
        return None
    return hmac.new(
        settings.secret_key.encode("utf-8"), ip.encode("utf-8"), hashlib.sha256
    ).hexdigest()
