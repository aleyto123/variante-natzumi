"""Servicio de autenticación: login, refresh, logout.

El service es dueño de la unidad de trabajo (ver autoflush/commit).
Se apoya en security.py para hashing y JWT.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from random import Random

from jose import JWTError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AuthenticationError
from app.core.security import (
    ACCESS_TOKEN_TYPE,
    REFRESH_TOKEN_TYPE,
    create_access_token,
    create_refresh_token,
    decode_token,
    verify_password,
)
from app.modules.auth import repository as repo
from app.modules.auth.avatars import avatar_options
from app.modules.auth.models import User
from app.modules.auth.schemas import CurrentUser, TokenResponse

_settings = get_settings()


def _hash_token(token: str) -> str:
    """Hash estable del token para almacenamiento (no reversible)."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _effective_permissions(user: User) -> list[str]:
    perms: set[str] = set()
    for role in user.roles:
        for permission in role.permissions:
            perms.add(permission.code)
    return sorted(perms)


def to_current_user(user: User) -> CurrentUser:
    roles = [role.code for role in user.roles]
    avatar_id = user.avatar_id
    if avatar_id is None:
        avatar_id = Random(user.id).choice(avatar_options(user.full_name, roles))
    return CurrentUser(
        id=user.id,
        email=user.email,
        username=user.username,
        full_name=user.full_name,
        roles=roles,
        avatar_id=avatar_id,
        permissions=_effective_permissions(user),
    )


def login(db: Session, email: str, password: str) -> TokenResponse:
    user = repo.get_user_by_email(db, email)
    # Mensaje genérico: no revelamos si el email existe o no.
    if user is None or not verify_password(password, user.password_hash):
        raise AuthenticationError("Credenciales inválidas.")
    if not user.is_active:
        raise AuthenticationError("La cuenta está desactivada.")

    user.last_login_at = datetime.now(timezone.utc)
    access = create_access_token(str(user.id))
    refresh = create_refresh_token(str(user.id))

    expires_at = datetime.now(timezone.utc) + timedelta(
        days=_settings.REFRESH_TOKEN_EXPIRE_DAYS
    )
    repo.add_refresh_token(
        db,
        user_id=user.id,
        token_hash=_hash_token(refresh),
        expires_at=expires_at,
    )
    db.commit()

    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=_settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


def refresh(db: Session, refresh_token: str) -> TokenResponse:
    try:
        payload = decode_token(refresh_token, expected_type=REFRESH_TOKEN_TYPE)
    except JWTError as exc:
        raise AuthenticationError("Refresh token inválido o expirado.") from exc

    stored = repo.get_refresh_token_by_hash(db, _hash_token(refresh_token))
    if stored is None or stored.revoked_at is not None:
        raise AuthenticationError("Refresh token revocado.")
    if stored.expires_at <= datetime.now(timezone.utc):
        raise AuthenticationError("Refresh token expirado.")

    user = repo.get_user_by_id(db, int(payload["sub"]))
    if user is None or not user.is_active:
        raise AuthenticationError("Usuario inválido o inactivo.")

    # Rotación: revocamos el refresh usado y emitimos uno nuevo.
    repo.revoke_refresh_token(db, stored)
    new_access = create_access_token(str(user.id))
    new_refresh = create_refresh_token(str(user.id))
    expires_at = datetime.now(timezone.utc) + timedelta(
        days=_settings.REFRESH_TOKEN_EXPIRE_DAYS
    )
    repo.add_refresh_token(
        db,
        user_id=user.id,
        token_hash=_hash_token(new_refresh),
        expires_at=expires_at,
    )
    db.commit()

    return TokenResponse(
        access_token=new_access,
        refresh_token=new_refresh,
        expires_in=_settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


def logout(db: Session, refresh_token: str) -> None:
    stored = repo.get_refresh_token_by_hash(db, _hash_token(refresh_token))
    if stored is not None and stored.revoked_at is None:
        repo.revoke_refresh_token(db, stored)
        db.commit()
    # Idempotente: no falla si el token no existe o ya fue revocado.


def get_current_user_from_token(db: Session, token: str) -> CurrentUser:
    """Valida un access token y devuelve el usuario efectivo con permisos."""
    try:
        payload = decode_token(token, expected_type=ACCESS_TOKEN_TYPE)
    except JWTError as exc:
        raise AuthenticationError("Token de acceso inválido o expirado.") from exc

    user = repo.get_user_by_id(db, int(payload["sub"]))
    if user is None or not user.is_active:
        raise AuthenticationError("Usuario inválido o inactivo.")
    return to_current_user(user)
