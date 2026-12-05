"""Cola de etiquetas compartida por las sesiones del personal."""

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.db.session import get_db
from app.modules.auth.dependencies import require_permission
from app.modules.catalog.models import Product, ProductVariant
from app.modules.catalog.schemas import VariantRead
from app.shared.responses import ok, paginated

router = APIRouter(tags=["catalog"])


@router.get("/labels/pending")
def pending_labels(
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=100),
    db: Session = Depends(get_db),
    _=Depends(require_permission("catalog:write")),
) -> dict:
    registered = select(ProductVariant).join(Product).where(
        Product.is_active.is_(True),
        ProductVariant.is_active.is_(True),
    )
    total_codes = db.scalar(select(func.count()).select_from(registered.subquery()))
    query = registered.where(ProductVariant.label_printed_at.is_(None))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    variants = db.scalars(query.order_by(ProductVariant.id).offset(
        (page - 1) * page_size
    ).limit(page_size))
    rows = [
        {**VariantRead.model_validate(variant).model_dump(), "name": variant.product.name}
        for variant in variants
    ]
    result = paginated(rows, page=page, page_size=page_size, total_items=total or 0)
    result["meta"]["total_codes"] = total_codes or 0
    return result


class PrintedLabels(BaseModel):
    variant_ids: list[int] = Field(min_length=1, max_length=100)


@router.post("/labels/printed")
def mark_printed(
    data: PrintedLabels,
    db: Session = Depends(get_db),
    _=Depends(require_permission("catalog:write")),
) -> dict:
    ids = set(data.variant_ids)
    found = set(db.scalars(select(ProductVariant.id).where(ProductVariant.id.in_(ids))))
    if found != ids:
        raise NotFoundError("Una de las etiquetas ya no pertenece al catálogo. Actualiza la lista.")
    db.execute(update(ProductVariant).where(
        ProductVariant.id.in_(ids), ProductVariant.label_printed_at.is_(None)
    ).values(label_printed_at=func.now()))
    db.commit()
    return ok({"marked": len(ids)})
