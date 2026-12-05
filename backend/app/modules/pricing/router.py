"""Endpoints del módulo precios (/api/v1/prices).

Lecturas: `pricing:read`. Escrituras: `pricing:write`.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.modules.auth.dependencies import require_permission
from app.modules.auth.schemas import CurrentUser
from app.modules.pricing import repository as repo
from app.modules.pricing import schemas, service
from app.shared.responses import ok, paginated

router = APIRouter(tags=["pricing"])


# ----------------------------- Listas ---------------------------------
@router.get("/price-lists")
def list_price_lists(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _=Depends(require_permission("pricing:read")),
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_price_lists(db, offset=offset, limit=page_size)
    data = [schemas.PriceListRead.model_validate(p).model_dump() for p in items]
    return paginated(data, page=page, page_size=page_size, total_items=total)


@router.post("/price-lists", status_code=201)
def create_price_list(
    payload: schemas.PriceListCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("pricing:write")),
) -> dict:
    price_list = service.create_price_list(db, payload)
    return ok(schemas.PriceListRead.model_validate(price_list).model_dump())


# ----------------------------- Precios --------------------------------
@router.get("/prices")
def list_prices(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    price_list_id: int | None = Query(None),
    variant_id: int | None = Query(None),
    db: Session = Depends(get_db),
    _=Depends(require_permission("pricing:read")),
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_prices(
        db,
        offset=offset,
        limit=page_size,
        price_list_id=price_list_id,
        variant_id=variant_id,
    )
    data = [schemas.PriceRead.model_validate(p).model_dump() for p in items]
    return paginated(data, page=page, page_size=page_size, total_items=total)


@router.put("/variants/{variant_id}/prices/{price_list_id}")
def upsert_price(
    variant_id: int,
    price_list_id: int,
    payload: schemas.PriceUpsert,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("pricing:write")),
) -> dict:
    record = service.upsert_price(db, variant_id, price_list_id, payload, user_id=user.id)
    return ok(schemas.PriceRead.model_validate(record).model_dump())


@router.get("/variants/{variant_id}/prices/{price_list_id}")
def get_price(
    variant_id: int,
    price_list_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("pricing:read")),
) -> dict:
    price = service.get_price_with_margin(db, variant_id, price_list_id)
    return ok(price.model_dump(mode="json"))


@router.get("/price-history")
def list_history(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    variant_id: int | None = Query(None),
    db: Session = Depends(get_db),
    _=Depends(require_permission("pricing:read")),
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_history(
        db, offset=offset, limit=page_size, variant_id=variant_id
    )
    data = [schemas.HistoryRead.model_validate(h).model_dump() for h in items]
    return paginated(data, page=page, page_size=page_size, total_items=total)
