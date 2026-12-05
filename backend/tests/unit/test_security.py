"""Pruebas unitarias de la capa de seguridad (hashing y JWT)."""

from __future__ import annotations

import pytest
from jose import JWTError

from app.core.security import (
    ACCESS_TOKEN_TYPE,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)


def test_password_hash_is_not_plaintext() -> None:
    plain = "Secreta123"
    hashed = hash_password(plain)
    assert hashed != plain
    assert hashed.startswith("$2")  # bcrypt


def test_verify_password_success() -> None:
    plain = "Secreta123"
    assert verify_password(plain, hash_password(plain)) is True


def test_verify_password_failure() -> None:
    assert verify_password("otra", hash_password("Secreta123")) is False


def test_access_token_roundtrip() -> None:
    token = create_access_token("42")
    payload = decode_token(token, expected_type=ACCESS_TOKEN_TYPE)
    assert payload["sub"] == "42"
    assert payload["type"] == ACCESS_TOKEN_TYPE


def test_token_type_mismatch_raises() -> None:
    refresh = create_refresh_token("42")
    with pytest.raises(JWTError):
        decode_token(refresh, expected_type=ACCESS_TOKEN_TYPE)


def test_password_over_72_bytes_is_rejected() -> None:
    # bcrypt no soporta > 72 bytes; debemos fallar explícitamente, no truncar.
    with pytest.raises(ValueError):
        hash_password("a" * 73)


def test_tokens_are_unique_even_in_same_second() -> None:
    # Regresión: dos refresh tokens emitidos en el mismo segundo deben diferir
    # (jti único). Evita el UniqueViolation en refresh_tokens.token_hash.
    t1 = create_refresh_token("42")
    t2 = create_refresh_token("42")
    assert t1 != t2


def test_decoding_garbage_raises() -> None:
    with pytest.raises(JWTError):
        decode_token("not-a-jwt")
