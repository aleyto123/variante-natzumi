"""Repositorio del módulo producción."""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.production.models import (
    ProductionOrder,
    ProductionOrderMaterial,
)


def get_order(db: Session, order_id: int) -> ProductionOrder | None:
    return db.get(ProductionOrder, order_id)


def get_order_by_code(db: Session, code: str) -> ProductionOrder | None:
    return db.execute(
        select(ProductionOrder).where(ProductionOrder.code == code)
    ).scalar_one_or_none()


def list_orders(
    db: Session,
    *,
    offset: int,
    limit: int,
    status: str | None,
    variant_id: int | None,
) -> tuple[list[ProductionOrder], int]:
    conditions = []
    if status is not None:
        conditions.append(ProductionOrder.status == status)
    if variant_id is not None:
        conditions.append(ProductionOrder.variant_id == variant_id)

    total = db.execute(
        select(func.count()).select_from(ProductionOrder).where(*conditions)
    ).scalar_one()
    stmt = (
        select(ProductionOrder)
        .where(*conditions)
        .order_by(ProductionOrder.created_at.desc(), ProductionOrder.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total


def add_material(
    db: Session,
    *,
    order_id: int,
    fabric_id: int,
    required_meters: Decimal,
    estimated_cost: Decimal | None,
) -> ProductionOrderMaterial:
    material = ProductionOrderMaterial(
        order_id=order_id,
        fabric_id=fabric_id,
        required_meters=required_meters,
        estimated_cost=estimated_cost,
    )
    db.add(material)
    return material
