"""Dependencias de FastAPI para autenticación y autorización.

- get_current_user: valida el Bearer token y devuelve el usuario efectivo.
- require_permission: fábrica de dependencias RBAC. La seguridad SIEMPRE
  existe en la API, nunca se delega a la UI (prompt maestro §23).
"""

from __future__ import annotations

from collections.abc import Callable

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import AuthenticationError, PermissionDeniedError
from app.db.session import get_db
from app.modules.auth import service
from app.modules.auth.schemas import CurrentUser

# auto_error=False para manejar el 401 con nuestro envelope consistente.
_bearer = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> CurrentUser:
    if credentials is None or not credentials.credentials:
        raise AuthenticationError("Se requiere autenticación.")
    return service.get_current_user_from_token(db, credentials.credentials)


def require_permission(permission: str) -> Callable[..., CurrentUser]:
    """Devuelve una dependencia que exige un permiso concreto."""

    def _checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if permission not in user.permissions:
            raise PermissionDeniedError(
                f"Se requiere el permiso '{permission}'."
            )
        return user

    return _checker
