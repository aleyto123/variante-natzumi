"""Repositorio del módulo auth: acceso a datos de usuarios y tokens.

El repositorio NO decide reglas de negocio ni hace commit; solo consultas
sobre la sesión activa (ver docs/01-arquitectura.md §3).
"""

from __future__ import annotations

from datetime import datetime, timezone

import unicodedata

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.modules.auth.models import RefreshToken, User


def get_user_by_email(db: Session, email: str) -> User | None:
    key = "".join(c for c in unicodedata.normalize("NFKD", email.strip().lower()) if not unicodedata.combining(c))
    stmt = select(User).where(or_(func.lower(User.email) == email.strip().lower(), User.username == key))
    return db.execute(stmt).scalar_one_or_none()


def get_user_by_id(db: Session, user_id: int) -> User | None:
    return db.get(User, user_id)


def add_refresh_token(
    db: Session,
    *,
    user_id: int,
    token_hash: str,
    expires_at: datetime,
) -> RefreshToken:
    token = RefreshToken(
        user_id=user_id,
        token_hash=token_hash,
        expires_at=expires_at,
    )
    db.add(token)
    return token


def get_refresh_token_by_hash(db: Session, token_hash: str) -> RefreshToken | None:
    stmt = select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    return db.execute(stmt).scalar_one_or_none()


def revoke_refresh_token(db: Session, token: RefreshToken) -> None:
    token.revoked_at = datetime.now(timezone.utc)
