"""Servicio del módulo precios: reglas de negocio.

- Un precio por (variante, lista) (UNIQUE). Upsert vía la misma operación.
- Todo cambio registra historial inmutable (auditoría).
- Margen calculado sobre precio de venta: (price - cost) / price * 100.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.modules.catalog import repository as catalog_repo
from app.modules.pricing import repository as repo
from app.modules.pricing import schemas
from app.modules.pricing.models import PriceList, ProductPrice

_CENTS = Decimal("0.01")
_PCT = Decimal("0.01")


def compute_margin(price: Decimal, cost: Decimal | None) -> Decimal | None:
    """Margen porcentual sobre el precio de venta. None si no hay costo."""
    if cost is None or price == 0:
        return None
    margin = (Decimal(price) - Decimal(cost)) / Decimal(price) * Decimal("100")
    return margin.quantize(_PCT, rounding=ROUND_HALF_UP)


# ----------------------------- Listas ---------------------------------
def create_price_list(db: Session, data: schemas.PriceListCreate) -> PriceList:
    if repo.get_price_list_by_code(db, data.code) is not None:
        raise ConflictError("Ya existe una lista de precios con ese código.")
    price_list = PriceList(
        code=data.code,
        name=data.name,
        currency=data.currency,
        is_active=data.is_active,
    )
    db.add(price_list)
    db.commit()
    db.refresh(price_list)
    return price_list


# ----------------------------- Precios --------------------------------
def upsert_price(
    db: Session,
    variant_id: int,
    price_list_id: int,
    data: schemas.PriceUpsert,
    user_id: int,
) -> ProductPrice:
    """Crea o actualiza el precio de una variante en una lista.

    Registra el cambio en `price_history`.
    """
    if catalog_repo.get_variant(db, variant_id) is None:
        raise NotFoundError("La variante no existe.")
    if repo.get_price_list(db, price_list_id) is None:
        raise NotFoundError("La lista de precios no existe.")

    price = data.price.quantize(_CENTS, rounding=ROUND_HALF_UP)
    cost = data.cost.quantize(_CENTS, rounding=ROUND_HALF_UP) if data.cost is not None else None

    existing = repo.get_price_by_combo(db, variant_id, price_list_id)
    old_price = None
    old_cost = None
    if existing is None:
        record = ProductPrice(
            variant_id=variant_id,
            price_list_id=price_list_id,
            price=price,
            cost=cost,
        )
        db.add(record)
    else:
        record = existing
        old_price = record.price
        old_cost = record.cost
        record.price = price
        record.cost = cost

    repo.add_history(
        db,
        variant_id=variant_id,
        price_list_id=price_list_id,
        old_price=old_price,
        new_price=price,
        old_cost=old_cost,
        new_cost=cost,
        user_id=user_id,
    )

    db.commit()
    db.refresh(record)
    return record


def get_price_with_margin(
    db: Session, variant_id: int, price_list_id: int
) -> schemas.PriceWithMargin:
    record = repo.get_price_by_combo(db, variant_id, price_list_id)
    if record is None:
        raise NotFoundError("No hay precio definido para esa variante y lista.")
    return schemas.PriceWithMargin(
        id=record.id,
        variant_id=record.variant_id,
        price_list_id=record.price_list_id,
        price=record.price,
        cost=record.cost,
        margin_percent=compute_margin(record.price, record.cost),
    )
