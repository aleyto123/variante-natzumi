"""Seguridad: hashing de contraseñas y tokens JWT.

Reglas (ver prompt maestro §22):
- Contraseñas NUNCA en texto plano (bcrypt).
- Access token de vida corta + refresh token con expiración/revocación.
- Secretos desde entorno (.env), nunca en el repositorio.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
from jose import JWTError, jwt

from app.core.config import get_settings

_settings = get_settings()

# bcrypt trunca las contraseñas a 72 bytes. Validamos para no truncar en silencio.
_BCRYPT_MAX_BYTES = 72
ACCESS_TOKEN_TYPE = "access"
REFRESH_TOKEN_TYPE = "refresh"


def _password_bytes(plain_password: str) -> bytes:
    data = plain_password.encode("utf-8")
    if len(data) > _BCRYPT_MAX_BYTES:
        raise ValueError(
            f"La contraseña supera el máximo soportado por bcrypt "
            f"({_BCRYPT_MAX_BYTES} bytes)."
        )
    return data


def hash_password(plain_password: str) -> str:
    """Devuelve el hash bcrypt de una contraseña en texto plano."""
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(_password_bytes(plain_password), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verifica una contraseña contra su hash. No lanza si el hash es inválido."""
    try:
        return bcrypt.checkpw(
            _password_bytes(plain_password), password_hash.encode("utf-8")
        )
    except (ValueError, TypeError):
        return False


def _create_token(
    subject: str,
    token_type: str,
    expires_delta: timedelta,
    extra_claims: dict[str, Any] | None = None,
) -> str:
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": subject,
        "type": token_type,
        "iat": now,
        "exp": now + expires_delta,
        # jti: identificador único por token. Evita colisiones cuando se emiten
        # varios tokens para el mismo sujeto en el mismo segundo (p. ej. refresh
        # rotation) y permite trazabilidad/revocación por token individual.
        "jti": uuid.uuid4().hex,
    }
    if extra_claims:
        payload.update(extra_claims)
    return jwt.encode(payload, _settings.JWT_SECRET, algorithm=_settings.JWT_ALGORITHM)


def create_access_token(subject: str, extra_claims: dict[str, Any] | None = None) -> str:
    """Crea un access token de vida corta."""
    return _create_token(
        subject,
        ACCESS_TOKEN_TYPE,
        timedelta(minutes=_settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        extra_claims,
    )


def create_refresh_token(subject: str) -> str:
    """Crea un refresh token."""
    return _create_token(
        subject,
        REFRESH_TOKEN_TYPE,
        timedelta(days=_settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )


def decode_token(token: str, expected_type: str | None = None) -> dict[str, Any]:
    """Decodifica y valida un JWT.

    Lanza `jose.JWTError` si es inválido/expiró o si el tipo no coincide.
    """
    payload = jwt.decode(
        token, _settings.JWT_SECRET, algorithms=[_settings.JWT_ALGORITHM]
    )
    if expected_type is not None and payload.get("type") != expected_type:
        raise JWTError("Tipo de token inválido")
    return payload
