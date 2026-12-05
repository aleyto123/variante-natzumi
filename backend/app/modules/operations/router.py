from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.db.session import get_db
from app.modules.auth.dependencies import require_permission
from app.modules.auth.schemas import CurrentUser
from app.modules.operations import models, schemas, service
from app.shared.responses import ok

router = APIRouter(tags=["operations"])


def record(row) -> dict:
    return {column.name: getattr(row, column.name) for column in row.__table__.columns}


@router.get("/suppliers")
def suppliers(
    db: Session = Depends(get_db), _=Depends(require_permission("purchasing:read"))
) -> dict:
    return ok(
        [record(s) for s in db.scalars(select(models.Supplier).order_by(models.Supplier.name))]
    )


@router.post("/suppliers", status_code=201)
def add_supplier(
    data: schemas.SupplierCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("purchasing:write")),
) -> dict:
    supplier = models.Supplier(**data.model_dump())
    db.add(supplier)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("El proveedor ya existe.") from exc
    return ok(record(supplier))


@router.get("/fabric-quotes")
def quotes(
    production_order_id: int | None = None,
    db: Session = Depends(get_db),
    _=Depends(require_permission("purchasing:read")),
) -> dict:
    query = select(models.FabricQuote).order_by(models.FabricQuote.id.desc())
    if production_order_id:
        query = query.where(models.FabricQuote.production_order_id == production_order_id)
    return ok([record(q) for q in db.scalars(query.limit(200))])


@router.post("/fabric-quotes", status_code=201)
def add_quote(
    data: schemas.QuoteCreate,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("purchasing:write")),
) -> dict:
    order = service.locked_order(db, data.production_order_id)
    supplier = db.get(models.Supplier, data.supplier_id)
    if supplier is None or not supplier.is_active:
        raise NotFoundError("El proveedor no está disponible.")
    if order.workflow_stage != "NEGOTIATION" or not any(
        m.fabric_id == data.fabric_id for m in order.materials
    ):
        raise ConflictError("Selecciona una tela planificada de una confección en negociación.")
    quote = models.FabricQuote(**data.model_dump(), created_by=user.id)
    db.add(quote)
    service.event(db, order, "NEGOTIATION", user.id, "Nueva cotización de proveedor")
    db.commit()
    return ok(record(quote))


@router.post("/fabric-quotes/{quote_id}/{action}")
def change_quote(
    quote_id: int,
    action: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("purchasing:write")),
) -> dict:
    return ok(record(service.quote_action(db, quote_id, action, user.id)))


@router.get("/fabric-cuts")
def cuts(
    production_order_id: int | None = None,
    db: Session = Depends(get_db),
    _=Depends(require_permission("production:read")),
) -> dict:
    query = select(models.FabricCut).order_by(models.FabricCut.id.desc())
    if production_order_id:
        query = query.where(models.FabricCut.production_order_id == production_order_id)
    return ok([record(c) for c in db.scalars(query.limit(200))])


@router.post("/fabric-cuts", status_code=201)
def add_cut(
    data: schemas.CutCreate,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("production:write")),
) -> dict:
    return ok(record(service.record_cut(db, data, user.id)))


@router.get("/production-orders/{order_id}/events")
def events(
    order_id: int, db: Session = Depends(get_db), _=Depends(require_permission("production:read"))
) -> dict:
    return ok(
        [
            record(e)
            for e in db.scalars(
                select(models.ProductionEvent)
                .where(models.ProductionEvent.production_order_id == order_id)
                .order_by(models.ProductionEvent.id)
            )
        ]
    )


@router.post("/production-orders/{order_id}/advance")
def advance_order(
    order_id: int,
    data: schemas.StageAction,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("production:write")),
) -> dict:
    return ok(record(service.advance(db, order_id, user.id, data.note)))
