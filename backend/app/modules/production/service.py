"""Servicio de producción: planificar, iniciar y completar órdenes.

Reglas de dominio (docs/03-api.md §5, prompt maestro §18, §38):
- Al crear: se calculan los materiales desde `fabric_consumption` y se
  congelan (snapshot) en la orden.
- Iniciar: descuenta metros de los rollos (FIFO por rollo más antiguo).
- Completar: da ENTRADA de stock de la variante vía inventory.apply_movement
  (tipo PRODUCTION). Es la ÚNICA vía por la que producción mueve stock.
- Cancelar: solo si no está completada.

Todas las operaciones son transaccionales.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.modules.catalog import repository as catalog_repo
from app.modules.catalog.models import VARIANT_BARCODE_PREFIX
from app.modules.fabric import repository as fabric_repo
from app.modules.fabric.models import FabricRoll
from app.modules.inventory import service as inventory_service
from app.modules.production import repository as repo
from app.modules.production import schemas
from app.modules.production.models import ProductionOrder


def _generate_code() -> str:
    """Genera un código de orden único y legible."""
    return f"OP-{datetime.now(timezone.utc):%Y%m%d}-{uuid.uuid4().hex[:6].upper()}"


def _plan_materials(
    db: Session, order: ProductionOrder
) -> list[Decimal]:
    """Calcula y crea los materiales de la orden desde el consumo de la variante.

    Devuelve la lista de metros requeridos (para validaciones previas).
    """
    consumptions = fabric_repo.list_consumption_by_variant(db, order.variant_id)
    if not consumptions:
        raise ValidationError(
            "La variante no tiene consumo de telas definido; no se puede planificar."
        )

    required: list[Decimal] = []
    for c in consumptions:
        meters = Decimal(c.meters_per_unit) * order.quantity
        # Costo estimado: promedio ponderado no es trivial; usamos None (se
        # completa al iniciar, cuando se descuentan rollos concretos).
        repo.add_material(
            db,
            order_id=order.id,
            fabric_id=c.fabric_id,
            required_meters=meters,
            estimated_cost=None,
        )
        required.append(meters)
    return required


def _available_meters(db: Session, fabric_id: int) -> Decimal:
    """Suma de metros disponibles en rollos activos de una tela."""
    rows = db.execute(
        select(FabricRoll).where(
            FabricRoll.fabric_id == fabric_id,
            FabricRoll.is_active.is_(True),
        )
    ).scalars().all()
    return sum((Decimal(r.remaining_meters) for r in rows), Decimal("0"))


def create_order(
    db: Session, data: schemas.OrderCreate, user_id: int
) -> ProductionOrder:
    if catalog_repo.get_variant(db, data.variant_id) is None:
        raise NotFoundError("La variante no existe.")

    code = data.code or _generate_code()
    if code.strip().startswith(VARIANT_BARCODE_PREFIX):
        raise ConflictError("El prefijo NMV: está reservado para etiquetas de prendas.")
    if repo.get_order_by_code(db, code) is not None:
        raise ConflictError("Ya existe una orden con ese código.")

    order = ProductionOrder(
        code=code,
        variant_id=data.variant_id,
        quantity=data.quantity,
        status="PLANNED",
        workflow_stage="NEGOTIATION",
        notes=data.notes,
        created_by=user_id,
    )
    db.add(order)
    db.flush()  # necesita id para los materiales

    _plan_materials(db, order)

    from app.modules.operations.service import event
    event(db, order, "NEGOTIATION", user_id, "Confección planificada")
    db.commit()
    db.refresh(order)
    return order


def start_order(db: Session, order_id: int) -> ProductionOrder:
    order = repo.get_order(db, order_id)
    if order is None:
        raise NotFoundError("La orden no existe.")
    if order.workflow_stage is not None:
        raise ConflictError("Registra los cortes del flujo de confección para iniciar.")
    if order.status != "PLANNED":
        raise ConflictError("Solo se puede iniciar una orden en estado PLANNED.")

    # Verificar disponibilidad ANTES de descontar nada (todo o nada).
    for material in order.materials:
        available = _available_meters(db, material.fabric_id)
        if available < Decimal(material.required_meters):
            raise ConflictError(
                f"Tela insuficiente (fabric_id={material.fabric_id}): "
                f"se requieren {material.required_meters} m y hay {available} m."
            )

    # Descontar metros de rollos FIFO (rollo más antiguo primero).
    for material in order.materials:
        remaining_needed = Decimal(material.required_meters)
        rolls = (
            db.execute(
                select(FabricRoll)
                .where(
                    FabricRoll.fabric_id == material.fabric_id,
                    FabricRoll.is_active.is_(True),
                    FabricRoll.remaining_meters > 0,
                )
                .order_by(FabricRoll.created_at, FabricRoll.id)
                .with_for_update()
            )
            .scalars()
            .all()
        )
        for roll in rolls:
            if remaining_needed <= 0:
                break
            take = min(Decimal(roll.remaining_meters), remaining_needed)
            roll.remaining_meters = Decimal(roll.remaining_meters) - take
            remaining_needed -= take

    order.status = "IN_PROGRESS"
    order.started_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(order)
    return order


def complete_order(db: Session, order_id: int, user_id: int) -> ProductionOrder:
    order = db.scalar(select(ProductionOrder).where(ProductionOrder.id == order_id).with_for_update())
    if order is None:
        raise NotFoundError("La orden no existe.")
    if order.status != "IN_PROGRESS":
        raise ConflictError(
            "Solo se puede completar una orden en estado IN_PROGRESS."
        )

    if order.workflow_stage is not None and order.workflow_stage != "READY_TO_STOCK":
        raise ConflictError("Completa el control de calidad antes del ingreso a almacén.")

    # Entrada de stock vía el servicio de inventario (única fuente de verdad).
    inventory_service.apply_movement(
        db,
        variant_id=order.variant_id,
        movement_type="PRODUCTION",
        quantity=order.quantity,
        reference_type="production_order",
        reference_id=str(order.id),
        reason=f"Producción completada ({order.code})",
        user_id=user_id,
    )

    order.status = "COMPLETED"
    order.completed_at = datetime.now(timezone.utc)
    if order.workflow_stage is not None:
        from app.modules.operations.service import event
        order.workflow_stage = "COMPLETED"
        event(db, order, "COMPLETED", user_id, "Ingreso de productos terminados a almacén")
    db.commit()
    db.refresh(order)
    return order


def cancel_order(db: Session, order_id: int, reason: str, user_id: int | None = None) -> ProductionOrder:
    order = db.scalar(select(ProductionOrder).where(ProductionOrder.id == order_id).with_for_update())
    if order is None:
        raise NotFoundError("La orden no existe.")
    if order.status == "COMPLETED":
        raise ConflictError("No se puede cancelar una orden completada.")
    if order.status == "CANCELLED":
        raise ConflictError("La orden ya está cancelada.")

    # Nota: si estaba IN_PROGRESS, los materiales ya se descontaron.
    # Revertirlos requeriría devolver metros a rollos concretos; para mantener
    # trazabilidad, registramos el motivo. (Mejora futura: reversar rollos.)
    order.status = "CANCELLED"
    order.notes = (order.notes or "") + f"\n[CANCELADA] {reason}"
    if user_id is not None:
        from app.modules.operations.service import event
        event(db, order, "CANCELLED", user_id, reason)
    db.commit()
    db.refresh(order)
    return order
