"""Repositorio del módulo precios."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.pricing.models import PriceHistory, PriceList, ProductPrice


# ----------------------------- Listas ---------------------------------
def get_price_list(db: Session, list_id: int) -> PriceList | None:
    return db.get(PriceList, list_id)


def get_price_list_by_code(db: Session, code: str) -> PriceList | None:
    return db.execute(
        select(PriceList).where(PriceList.code == code)
    ).scalar_one_or_none()


def list_price_lists(
    db: Session, *, offset: int, limit: int
) -> tuple[list[PriceList], int]:
    total = db.execute(select(func.count()).select_from(PriceList)).scalar_one()
    stmt = (
        select(PriceList).order_by(PriceList.name).offset(offset).limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total


# ----------------------------- Precios --------------------------------
def get_price(db: Session, price_id: int) -> ProductPrice | None:
    return db.get(ProductPrice, price_id)


def get_price_by_combo(
    db: Session, variant_id: int, price_list_id: int
) -> ProductPrice | None:
    return db.execute(
        select(ProductPrice).where(
            ProductPrice.variant_id == variant_id,
            ProductPrice.price_list_id == price_list_id,
        )
    ).scalar_one_or_none()


def list_prices(
    db: Session, *, offset: int, limit: int, price_list_id: int | None, variant_id: int | None
) -> tuple[list[ProductPrice], int]:
    conditions = []
    if price_list_id is not None:
        conditions.append(ProductPrice.price_list_id == price_list_id)
    if variant_id is not None:
        conditions.append(ProductPrice.variant_id == variant_id)

    total = db.execute(
        select(func.count()).select_from(ProductPrice).where(*conditions)
    ).scalar_one()
    stmt = (
        select(ProductPrice)
        .where(*conditions)
        .order_by(ProductPrice.variant_id)
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total


# ----------------------------- Historial ------------------------------
def add_history(
    db: Session,
    *,
    variant_id: int,
    price_list_id: int,
    old_price,
    new_price,
    old_cost,
    new_cost,
    user_id: int | None,
) -> PriceHistory:
    entry = PriceHistory(
        variant_id=variant_id,
        price_list_id=price_list_id,
        old_price=old_price,
        new_price=new_price,
        old_cost=old_cost,
        new_cost=new_cost,
        user_id=user_id,
    )
    db.add(entry)
    return entry


def list_history(
    db: Session, *, offset: int, limit: int, variant_id: int | None
) -> tuple[list[PriceHistory], int]:
    conditions = []
    if variant_id is not None:
        conditions.append(PriceHistory.variant_id == variant_id)

    total = db.execute(
        select(func.count()).select_from(PriceHistory).where(*conditions)
    ).scalar_one()
    stmt = (
        select(PriceHistory)
        .where(*conditions)
        .order_by(PriceHistory.created_at.desc(), PriceHistory.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total
