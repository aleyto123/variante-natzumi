"""Endpoints del módulo inventario (/api/v1/inventory).

- Lecturas de Almacén: acceso al módulo según el perfil del usuario.
- Ajuste manual: permiso `inventory:write`.
No existe endpoint para fijar stock directo (§8).
"""

from __future__ import annotations

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError, PermissionDeniedError
from app.db.session import get_db
from app.modules.auth.dependencies import get_current_user, require_permission
from app.modules.auth.schemas import CurrentUser
from app.modules.inventory import repository as repo
from app.modules.inventory import schemas, service
from app.modules.inventory.models import Inventory, InventoryMovement
from app.shared.responses import ok, paginated

router = APIRouter(prefix="/inventory", tags=["inventory"])


def require_warehouse_access(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if not user.can_access_warehouse:
        raise PermissionDeniedError("Tu perfil no tiene acceso al almacén.")
    return user


def describe_rows(db: Session, items: list, schema: type[BaseModel]) -> list[dict]:
    variants = repo.describe_variants(db, [item.variant_id for item in items])
    return [
        {**schema.model_validate(item).model_dump(), "variant": variants.get(item.variant_id)}
        for item in items
    ]


@router.get("")
def list_inventory(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _=Depends(require_warehouse_access),
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_balances(db, offset=offset, limit=page_size)
    data = describe_rows(db, items, schemas.InventoryRead)
    return paginated(data, page=page, page_size=page_size, total_items=total)


@router.get("/movements")
def list_movements(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    variant_id: int | None = Query(None),
    movement_type: str | None = Query(None),
    db: Session = Depends(get_db),
    _=Depends(require_warehouse_access),
    days: int | None = Query(None, ge=1, le=365),
    dashboard: bool = False,
) -> dict:
    offset = (page - 1) * page_size
    today = datetime.now(ZoneInfo("America/Lima")).replace(hour=0, minute=0, second=0, microsecond=0)
    items, total = repo.list_movements(
        db,
        offset=offset,
        limit=page_size,
        variant_id=variant_id,
        movement_type=movement_type,
        since=today - timedelta(days=days - 1) if days is not None else None,
    )
    data = describe_rows(db, items, schemas.MovementRead)
    result = paginated(data, page=page, page_size=page_size, total_items=total)
    if dashboard:
        count, incoming, outgoing = db.execute(
            select(
                func.count(),
                func.count().filter(InventoryMovement.quantity > 0),
                func.count().filter(InventoryMovement.quantity < 0),
            ).select_from(InventoryMovement).where(
                InventoryMovement.created_at >= today,
                InventoryMovement.created_at < today + timedelta(days=1),
            )
        ).one()
        result["meta"]["summary"] = {
            "today": count,
            "incoming": incoming,
            "outgoing": outgoing,
            "stock": db.scalar(select(func.coalesce(func.sum(Inventory.quantity), 0))),
        }
    return result


@router.get("/{variant_id}")
def get_inventory(
    variant_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_warehouse_access),
) -> dict:
    balance = repo.get_by_variant(db, variant_id)
    if balance is None:
        raise NotFoundError("No hay registro de inventario para esa variante.")
    return ok(describe_rows(db, [balance], schemas.InventoryRead)[0])


@router.post("/adjustments", status_code=201)
def adjust_inventory(
    payload: schemas.AdjustmentCreate,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("inventory:write")),
) -> dict:
    movement = service.adjust(db, payload, user_id=user.id)
    return ok(describe_rows(db, [movement], schemas.MovementRead)[0])
