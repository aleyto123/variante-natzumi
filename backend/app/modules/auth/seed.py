"""Seed de identidad: permisos, roles y usuario administrador.

Idempotente: puede ejecutarse varias veces sin duplicar datos.

Uso:
    python -m app.modules.auth.seed

La contraseña inicial del dueño se define en LKM_SEED_OWNER_PASSWORD.
El ayudante para crear un administrador usa LKM_SEED_ADMIN_EMAIL
y LKM_SEED_ADMIN_PASSWORD.
"""

from __future__ import annotations

import logging
import os
from secrets import choice

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.modules.auth.avatars import avatar_options
from app.modules.auth.models import Permission, Role, User, UserRole

logger = logging.getLogger(__name__)

# Matriz de permisos propuesta en docs/03-api.md §13.
PERMISSIONS: dict[str, str] = {
    "users:read": "Ver usuarios",
    "users:write": "Crear/editar usuarios y roles",
    "catalog:read": "Ver catálogo",
    "catalog:write": "Gestionar catálogo",
    "inventory:read": "Ver inventario",
    "inventory:write": "Gestionar inventario",
    "pricing:read": "Ver tarifas",
    "pricing:write": "Gestionar tarifas",
    "orders:read": "Ver pedidos",
    "orders:write": "Gestionar pedidos",
    "sales:read": "Ver ventas",
    "sales:write": "Registrar ventas",
    "production:read": "Ver producción",
    "production:write": "Gestionar producción",
    "audit:read": "Ver auditoría",
    "reports:read": "Ver indicadores y reportes",
    "purchasing:read": "Ver proveedores y compras",
    "purchasing:write": "Negociar y recibir compras",
}

# Roles iniciales con sus permisos (según matriz RBAC).
ROLES: dict[str, dict[str, object]] = {
    "ADMIN": {
        "name": "Administrador",
        "permissions": list(PERMISSIONS.keys()),
    },
    "VENDEDOR": {
        "name": "Vendedor",
        "permissions": [
            "catalog:read",
            "inventory:read",
            "orders:read",
            "orders:write",
            "sales:read",
            "sales:write",
        ],
    },
    "PRODUCCION": {
        "name": "Producción",
        "permissions": [
            "catalog:read",
            "inventory:read",
            "orders:read",
            "production:read",
            "production:write",
        ],
    },
    "INVENTARIO": {
        "name": "Inventario",
        "permissions": [
            "catalog:read",
            "inventory:read",
            "inventory:write",
        ],
    },
}

ROLES["DUENO"] = {"name": "Dueño / Dirección", "permissions": list(PERMISSIONS)}
ROLES["OPERADOR"] = {"name": "Operador logístico", "permissions": [
    "catalog:read", "inventory:read", "inventory:write", "production:read",
    "production:write", "orders:read", "purchasing:read", "purchasing:write",
]}
ROLES["DUENO"]["permissions"] = list(PERMISSIONS)
ROLES["ADMIN"]["permissions"] = list(PERMISSIONS)
ROLES["CLIENTE"] = {"name": "Cliente", "permissions": []}

def _get_or_create_permission(db: Session, code: str, description: str) -> Permission:
    perm = db.execute(
        select(Permission).where(Permission.code == code)
    ).scalar_one_or_none()
    if perm is None:
        perm = Permission(code=code, description=description)
        db.add(perm)
        db.flush()
    return perm


def _get_or_create_role(db: Session, code: str, name: str) -> Role:
    role = db.execute(select(Role).where(Role.code == code)).scalar_one_or_none()
    if role is None:
        role = Role(code=code, name=name)
        db.add(role)
        db.flush()
    return role


def seed_permissions_and_roles(db: Session) -> None:
    perms_by_code: dict[str, Permission] = {
        code: _get_or_create_permission(db, code, desc)
        for code, desc in PERMISSIONS.items()
    }

    for role_code, data in ROLES.items():
        role = _get_or_create_role(db, role_code, str(data["name"]))
        wanted = {perms_by_code[p] for p in data["permissions"]}  # type: ignore[index]
        # Sincroniza permisos del rol (idempotente, sin duplicar).
        role.permissions = list(wanted)


def seed_admin_user(db: Session) -> User:
    email = os.getenv("LKM_SEED_ADMIN_EMAIL", "").strip().lower()
    if not email:
        raise RuntimeError("Configura LKM_SEED_ADMIN_EMAIL para identificar al administrador.")

    user = db.execute(
        select(User).where(User.email == email)
    ).scalar_one_or_none()
    if user is None:
        password = os.getenv("LKM_SEED_ADMIN_PASSWORD", "")
        if len(password) < 12:
            raise RuntimeError("Configura LKM_SEED_ADMIN_PASSWORD con al menos 12 caracteres.")
        user = User(
            email=email,
            password_hash=hash_password(password),
            full_name="Administrador",
            is_active=True,
        )
        db.add(user)
        db.flush()

    admin_role = db.execute(
        select(Role).where(Role.code == "ADMIN")
    ).scalar_one()

    # Asigna rol ADMIN si no lo tiene (idempotente).
    has_admin = db.execute(
        select(UserRole).where(
            UserRole.user_id == user.id, UserRole.role_id == admin_role.id
        )
    ).scalar_one_or_none()
    if has_admin is None:
        db.add(UserRole(user_id=user.id, role_id=admin_role.id))

    return user


def run() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    with SessionLocal() as db:
        seed_permissions_and_roles(db)
        owner = db.scalar(select(User).where(User.username == "dueno"))
        if owner is None:
            owner_password = os.getenv("LKM_SEED_OWNER_PASSWORD", "")
            if len(owner_password) < 12:
                raise RuntimeError("Configura LKM_SEED_OWNER_PASSWORD con al menos 12 caracteres.")
            owner = User(username="dueno", email="dueno@lineakids.com", full_name="Dueño",
                         password_hash=hash_password(owner_password), is_active=True)
            owner.roles = [db.scalar(select(Role).where(Role.code == "DUENO"))]
            db.add(owner)
        db.flush()
        accounts = db.scalars(select(User).where(User.avatar_id.is_(None)).with_for_update())
        for account in accounts:
            role_codes = [role.code for role in account.roles]
            account.avatar_id = choice(avatar_options(account.full_name, role_codes))
        db.commit()
        logger.info("Seed completado. Dueño configurado.")


if __name__ == "__main__":
    run()
