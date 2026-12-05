"""Repositorio del módulo telas."""

from __future__ import annotations

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.modules.fabric.models import Fabric, FabricConsumption, FabricRoll


# ----------------------------- Telas ----------------------------------
def get_fabric(db: Session, fabric_id: int) -> Fabric | None:
    return db.get(Fabric, fabric_id)


def get_fabric_by_code(db: Session, code: str) -> Fabric | None:
    return db.execute(
        select(Fabric).where(Fabric.code == code)
    ).scalar_one_or_none()


def list_fabrics(
    db: Session, *, offset: int, limit: int, search: str | None, only_active: bool
) -> tuple[list[Fabric], int]:
    conditions = []
    if search:
        like = f"%{search}%"
        conditions.append(or_(Fabric.name.ilike(like), Fabric.code.ilike(like)))
    if only_active:
        conditions.append(Fabric.is_active.is_(True))

    total = db.execute(
        select(func.count()).select_from(Fabric).where(*conditions)
    ).scalar_one()
    stmt = (
        select(Fabric)
        .where(*conditions)
        .order_by(Fabric.name)
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total


# ----------------------------- Rollos ---------------------------------
def get_roll(db: Session, roll_id: int) -> FabricRoll | None:
    return db.get(FabricRoll, roll_id)


def get_roll_by_code(db: Session, code: str) -> FabricRoll | None:
    return db.execute(
        select(FabricRoll).where(FabricRoll.code == code)
    ).scalar_one_or_none()


def list_rolls(
    db: Session, *, offset: int, limit: int, fabric_id: int | None
) -> tuple[list[FabricRoll], int]:
    conditions = []
    if fabric_id is not None:
        conditions.append(FabricRoll.fabric_id == fabric_id)

    total = db.execute(
        select(func.count()).select_from(FabricRoll).where(*conditions)
    ).scalar_one()
    stmt = (
        select(FabricRoll)
        .where(*conditions)
        .order_by(FabricRoll.code)
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total


# ----------------------------- Consumo --------------------------------
def get_consumption(db: Session, consumption_id: int) -> FabricConsumption | None:
    return db.get(FabricConsumption, consumption_id)


def get_consumption_by_combo(
    db: Session, variant_id: int, fabric_id: int
) -> FabricConsumption | None:
    return db.execute(
        select(FabricConsumption).where(
            FabricConsumption.variant_id == variant_id,
            FabricConsumption.fabric_id == fabric_id,
        )
    ).scalar_one_or_none()


def list_consumption_by_variant(
    db: Session, variant_id: int
) -> list[FabricConsumption]:
    return list(
        db.execute(
            select(FabricConsumption).where(
                FabricConsumption.variant_id == variant_id
            )
        )
        .scalars()
        .all()
    )
