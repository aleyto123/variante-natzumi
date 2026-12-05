"""Servicio del módulo telas: reglas de negocio.

Errores de dominio:
- 409 FABRIC_CODE_EXISTS / ROLL_CODE_EXISTS / CONSUMPTION_EXISTS
- 404 FABRIC_NOT_FOUND / ROLL_NOT_FOUND / VARIANT_NOT_FOUND / CONSUMPTION_NOT_FOUND
- 422 VALIDATION_ERROR (rollo con remaining > length, p. ej.)
"""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.modules.catalog import repository as catalog_repo
from app.modules.fabric import repository as repo
from app.modules.fabric import schemas
from app.modules.fabric.models import Fabric, FabricConsumption, FabricRoll


# ----------------------------- Telas ----------------------------------
def create_fabric(db: Session, data: schemas.FabricCreate) -> Fabric:
    if repo.get_fabric_by_code(db, data.code) is not None:
        raise ConflictError("Ya existe una tela con ese código.")
    fabric = Fabric(
        code=data.code,
        name=data.name,
        fabric_type=data.fabric_type,
        color=data.color,
        unit=data.unit,
        supplier=data.supplier,
        is_active=data.is_active,
    )
    db.add(fabric)
    db.commit()
    db.refresh(fabric)
    return fabric


def update_fabric(
    db: Session, fabric_id: int, data: schemas.FabricUpdate
) -> Fabric:
    fabric = repo.get_fabric(db, fabric_id)
    if fabric is None:
        raise NotFoundError("La tela no existe.")
    payload = data.model_dump(exclude_unset=True)
    for field, value in payload.items():
        setattr(fabric, field, value)
    db.commit()
    db.refresh(fabric)
    return fabric


# ----------------------------- Rollos ---------------------------------
def create_roll(
    db: Session, fabric_id: int, data: schemas.RollCreate
) -> FabricRoll:
    fabric = repo.get_fabric(db, fabric_id)
    if fabric is None:
        raise NotFoundError("La tela no existe.")
    if repo.get_roll_by_code(db, data.code) is not None:
        raise ConflictError("Ya existe un rollo con ese código.")

    remaining = (
        data.remaining_meters
        if data.remaining_meters is not None
        else data.length_meters
    )
    if remaining > data.length_meters:
        raise ValidationError(
            "Los metros disponibles no pueden superar los metros del rollo."
        )

    roll = FabricRoll(
        fabric_id=fabric_id,
        code=data.code,
        length_meters=data.length_meters,
        remaining_meters=remaining,
        cost_per_meter=data.cost_per_meter,
    )
    db.add(roll)
    db.commit()
    db.refresh(roll)
    return roll


# ----------------------------- Consumo --------------------------------
def create_consumption(
    db: Session, data: schemas.ConsumptionCreate
) -> FabricConsumption:
    if catalog_repo.get_variant(db, data.variant_id) is None:
        raise NotFoundError("La variante no existe.")
    if repo.get_fabric(db, data.fabric_id) is None:
        raise NotFoundError("La tela no existe.")
    if (
        repo.get_consumption_by_combo(db, data.variant_id, data.fabric_id)
        is not None
    ):
        raise ConflictError(
            "Ya existe un consumo de esa tela para esa variante."
        )

    consumption = FabricConsumption(
        variant_id=data.variant_id,
        fabric_id=data.fabric_id,
        meters_per_unit=data.meters_per_unit,
        note=data.note,
    )
    db.add(consumption)
    db.commit()
    db.refresh(consumption)
    return consumption


def update_consumption(
    db: Session, consumption_id: int, meters_per_unit: Decimal, note: str | None
) -> FabricConsumption:
    consumption = repo.get_consumption(db, consumption_id)
    if consumption is None:
        raise NotFoundError("El consumo no existe.")
    if meters_per_unit <= 0:
        raise ValidationError("Los metros por unidad deben ser mayores que cero.")
    consumption.meters_per_unit = meters_per_unit
    if note is not None:
        consumption.note = note
    db.commit()
    db.refresh(consumption)
    return consumption


def delete_consumption(db: Session, consumption_id: int) -> None:
    consumption = repo.get_consumption(db, consumption_id)
    if consumption is None:
        raise NotFoundError("El consumo no existe.")
    db.delete(consumption)
    db.commit()
