"""Endpoints del módulo telas (/api/v1).

Lecturas: `inventory:read` (las telas son insumo de inventario).
Escrituras: `inventory:write`.
"""

from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.modules.auth.dependencies import require_permission
from app.modules.fabric import repository as repo
from app.modules.fabric import schemas, service
from app.shared.responses import ok, paginated

router = APIRouter(tags=["fabric"])


# ----------------------------- Telas ----------------------------------
@router.get("/fabrics")
def list_fabrics(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: str | None = Query(None),
    only_active: bool = Query(False),
    db: Session = Depends(get_db),
    _=Depends(require_permission("inventory:read")),
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_fabrics(
        db, offset=offset, limit=page_size, search=search, only_active=only_active
    )
    data = [schemas.FabricRead.model_validate(f).model_dump() for f in items]
    return paginated(data, page=page, page_size=page_size, total_items=total)


@router.post("/fabrics", status_code=201)
def create_fabric(
    payload: schemas.FabricCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("inventory:write")),
) -> dict:
    fabric = service.create_fabric(db, payload)
    return ok(schemas.FabricRead.model_validate(fabric).model_dump())


@router.patch("/fabrics/{fabric_id}")
def update_fabric(
    fabric_id: int,
    payload: schemas.FabricUpdate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("inventory:write")),
) -> dict:
    fabric = service.update_fabric(db, fabric_id, payload)
    return ok(schemas.FabricRead.model_validate(fabric).model_dump())


# ----------------------------- Rollos ---------------------------------
@router.get("/fabric-rolls")
def list_rolls(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    fabric_id: int | None = Query(None),
    db: Session = Depends(get_db),
    _=Depends(require_permission("inventory:read")),
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_rolls(
        db, offset=offset, limit=page_size, fabric_id=fabric_id
    )
    data = [schemas.RollRead.model_validate(r).model_dump() for r in items]
    return paginated(data, page=page, page_size=page_size, total_items=total)


@router.post("/fabrics/{fabric_id}/rolls", status_code=201)
def create_roll(
    fabric_id: int,
    payload: schemas.RollCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("inventory:write")),
) -> dict:
    roll = service.create_roll(db, fabric_id, payload)
    return ok(schemas.RollRead.model_validate(roll).model_dump())


# ----------------------------- Consumo --------------------------------
@router.get("/variants/{variant_id}/consumption")
def list_consumption(
    variant_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("inventory:read")),
) -> dict:
    items = repo.list_consumption_by_variant(db, variant_id)
    data = [schemas.ConsumptionRead.model_validate(c).model_dump() for c in items]
    return ok(data)


@router.post("/consumption", status_code=201)
def create_consumption(
    payload: schemas.ConsumptionCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("inventory:write")),
) -> dict:
    consumption = service.create_consumption(db, payload)
    return ok(schemas.ConsumptionRead.model_validate(consumption).model_dump())


class ConsumptionUpdate(BaseModel):
    meters_per_unit: Decimal = Field(gt=0)
    note: str | None = None


@router.patch("/consumption/{consumption_id}")
def update_consumption(
    consumption_id: int,
    payload: ConsumptionUpdate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("inventory:write")),
) -> dict:
    consumption = service.update_consumption(
        db, consumption_id, payload.meters_per_unit, payload.note
    )
    return ok(schemas.ConsumptionRead.model_validate(consumption).model_dump())


@router.delete("/consumption/{consumption_id}", status_code=200)
def delete_consumption(
    consumption_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("inventory:write")),
) -> dict:
    service.delete_consumption(db, consumption_id)
    return ok({"deleted": True})
