"""Registro público exclusivamente de clientes y gestión de personal por el dueño."""

import re
import unicodedata
from secrets import choice

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError, PermissionDeniedError
from app.core.security import hash_password
from app.db.session import get_db
from app.modules.auth.avatars import avatar_options
from app.modules.auth.dependencies import get_current_user, require_permission
from app.modules.auth.models import AuditEvent, Role, User
from app.modules.auth.schemas import (
    AvatarUpdate,
    CurrentUser,
    PasswordChange,
    ProfileUpdate,
    RegisterRequest,
    StaffCreate,
    StaffUpdate,
)
from app.modules.auth.service import to_current_user
from app.modules.sales.models import Customer
from app.shared.responses import ok

router = APIRouter(tags=["accounts"])


def normalized_username(value: str) -> str:
    return "".join(
        c
        for c in unicodedata.normalize("NFKD", value.strip().lower())
        if not unicodedata.combining(c)
    )


def audit(db: Session, actor_id: int | None, action: str, target: str, detail: str = "") -> None:
    db.add(AuditEvent(actor_id=actor_id, action=action, target=target, detail=detail[:500]))


@router.post("/auth/register", status_code=201)
def register(data: RegisterRequest, db: Session = Depends(get_db)) -> dict:
    role = db.scalar(select(Role).where(Role.code == "CLIENTE"))
    if role is None:
        raise ConflictError("Ejecuta primero el seed de roles.")
    user = User(
        email=str(data.email).lower(),
        full_name=data.full_name,
        avatar_id=choice(avatar_options(data.full_name, [role.code])),
        password_hash=hash_password(data.password),
        roles=[role],
    )
    db.add(user)
    try:
        db.flush()
        db.add(
            Customer(
                user_id=user.id,
                name=user.full_name,
                email=user.email,
                phone=data.phone,
                address=data.address,
            )
        )
        audit(db, user.id, "account.register", str(user.id))
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("No se pudo registrar esta cuenta. Revisa el correo.") from exc
    return ok(to_current_user(user).model_dump())


@router.get("/account/profile")
def profile(db: Session = Depends(get_db), user: CurrentUser = Depends(get_current_user)) -> dict:
    customer = db.scalar(select(Customer).where(Customer.user_id == user.id))
    return ok(
        {
            **user.model_dump(),
            "phone": customer.phone if customer else "",
            "address": customer.address if customer else "",
        }
    )


@router.patch("/account/profile")
def update_profile(
    data: ProfileUpdate,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    customer = db.scalar(select(Customer).where(Customer.user_id == user.id))
    if customer is None:
        customer = Customer(user_id=user.id, name=data.full_name, email=user.email)
        db.add(customer)
    db.get(User, user.id).full_name = data.full_name
    customer.name, customer.phone, customer.address = data.full_name, data.phone, data.address
    db.commit()
    return ok({"updated": True})


@router.patch("/account/avatar")
def update_avatar(
    data: AvatarUpdate,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    account = db.get(User, user.id)
    if account is None:
        raise NotFoundError("La cuenta no existe.")
    account.avatar_id = data.avatar_id
    db.commit()
    return ok({"avatar_id": data.avatar_id})


@router.get("/staff")
def staff(db: Session = Depends(get_db), _=Depends(require_permission("users:read"))) -> dict:
    users = db.scalars(
        select(User)
        .where(User.roles.any(Role.code.in_(["DUENO", "ADMIN", "VENDEDOR", "OPERADOR"])))
        .order_by(User.id)
    ).all()
    return ok(
        [
            {
                **to_current_user(u).model_dump(),
                "is_active": u.is_active,
                "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
            }
            for u in users
        ]
    )


@router.post("/staff", status_code=201)
def create_staff(
    data: StaffCreate,
    db: Session = Depends(get_db),
    owner: CurrentUser = Depends(require_permission("users:write")),
) -> dict:
    username = normalized_username(data.username)
    if not re.fullmatch(r"[a-z0-9_.-]{3,100}", username) or username in {"dueno", "admin"}:
        raise ConflictError("Nombre de usuario reservado.")
    role = db.scalar(select(Role).where(Role.code == data.role))
    if role is None:
        raise ConflictError("El rol todavía no está configurado.")
    user = User(
        username=username,
        email=str(data.email).lower(),
        full_name=data.full_name,
        avatar_id=choice(avatar_options(data.full_name, [role.code])),
        password_hash=hash_password(data.password),
        roles=[role],
    )
    db.add(user)
    try:
        db.flush()
        audit(db, owner.id, "staff.create", str(user.id), data.role)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("El usuario o correo ya está registrado.") from exc
    return ok(to_current_user(user).model_dump())


@router.patch("/staff/{user_id}")
def update_staff(
    user_id: int,
    data: StaffUpdate,
    db: Session = Depends(get_db),
    owner: CurrentUser = Depends(require_permission("users:write")),
) -> dict:
    target = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if target is None:
        raise NotFoundError("La cuenta no existe.")
    if any(r.code in {"DUENO", "ADMIN", "CLIENTE"} for r in target.roles):
        raise PermissionDeniedError("Esta operación solo administra vendedores y operadores.")
    if data.role is not None:
        role = db.scalar(select(Role).where(Role.code == data.role))
        if role is None:
            raise ConflictError("El rol no está configurado.")
        target.roles = [role]
    if data.is_active is not None:
        target.is_active = data.is_active
    audit(db, owner.id, "staff.update", str(user_id), f"activo={target.is_active}")
    db.commit()
    return ok({"updated": True})


@router.get("/audit")
def audit_events(
    db: Session = Depends(get_db), _=Depends(require_permission("audit:read"))
) -> dict:
    events = db.scalars(select(AuditEvent).order_by(AuditEvent.id.desc()).limit(100)).all()
    actor_ids = {e.actor_id for e in events if e.actor_id is not None}
    actors = {u.id: u.full_name for u in db.scalars(select(User).where(User.id.in_(actor_ids))).all()} if actor_ids else {}
    return ok(
        [
            {
                "id": e.id,
                "actor_id": e.actor_id,
                "actor_name": actors.get(e.actor_id),
                "action": e.action,
                "target": e.target,
                "detail": e.detail,
                "created_at": e.created_at.isoformat(),
            }
            for e in events
        ]
    )


@router.post("/account/password")
def change_password(
    data: "PasswordChange",
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
) -> dict:
    from datetime import datetime, timezone

    from app.core.security import verify_password
    from app.modules.auth.models import RefreshToken

    user = db.get(User, current.id)
    if not verify_password(data.current_password, user.password_hash):
        raise PermissionDeniedError("La contraseña actual no es correcta.")
    user.password_hash = hash_password(data.password)
    for token in db.scalars(
        select(RefreshToken).where(
            RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)
        )
    ):
        token.revoked_at = datetime.now(timezone.utc)
    audit(db, user.id, "account.password", str(user.id))
    db.commit()
    return ok({"changed": True})
