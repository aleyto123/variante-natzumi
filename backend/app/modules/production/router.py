"""Endpoints del módulo producción (/api/v1/production-orders).

Permisos: `production:read` para lecturas, `production:write` para acciones.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.db.session import get_db
from app.modules.auth.dependencies import require_permission
from app.modules.auth.schemas import CurrentUser
from app.modules.production import repository as repo
from app.modules.production import schemas, service
from app.shared.responses import ok, paginated

router = APIRouter(prefix="/production-orders", tags=["production"])


@router.get("")
def list_orders(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: str | None = Query(None),
    variant_id: int | None = Query(None),
    db: Session = Depends(get_db),
    _=Depends(require_permission("production:read")),
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_orders(
        db, offset=offset, limit=page_size, status=status, variant_id=variant_id
    )
    data = [schemas.OrderRead.model_validate(o).model_dump() for o in items]
    return paginated(data, page=page, page_size=page_size, total_items=total)


@router.get("/{order_id}")
def get_order(order_id: int, db: Session = Depends(get_db), _=Depends(require_permission("production:read"))) -> dict:
    order = repo.get_order(db, order_id)
    if order is None:
        raise NotFoundError("La orden no existe.")
    detail = schemas.OrderDetail(
        **schemas.OrderRead.model_validate(order).model_dump(),
        materials=[schemas.MaterialRead.model_validate(m) for m in order.materials],
    )
    return ok(detail.model_dump(mode="json"))


@router.post("", status_code=201)
def create_order(
    payload: schemas.OrderCreate,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("production:write")),
) -> dict:
    order = service.create_order(db, payload, user_id=user.id)
    detail = schemas.OrderDetail(
        **schemas.OrderRead.model_validate(order).model_dump(),
        materials=[schemas.MaterialRead.model_validate(m) for m in order.materials],
    )
    return ok(detail.model_dump(mode="json"))


@router.post("/{order_id}/start")
def start_order(
    order_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("production:write")),
) -> dict:
    order = service.start_order(db, order_id)
    return ok(schemas.OrderRead.model_validate(order).model_dump())


@router.post("/{order_id}/complete")
def complete_order(
    order_id: int,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("production:write")),
) -> dict:
    order = service.complete_order(db, order_id, user_id=user.id)
    return ok(schemas.OrderRead.model_validate(order).model_dump())


@router.post("/{order_id}/cancel")
def cancel_order(
    order_id: int,
    payload: schemas.OrderCancel,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("production:write")),
) -> dict:
    order = service.cancel_order(db, order_id, reason=payload.reason, user_id=user.id)
    return ok(schemas.OrderRead.model_validate(order).model_dump())
