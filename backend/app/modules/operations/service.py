from datetime import datetime, timezone
from decimal import ROUND_CEILING, Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.modules.auth.accounts import audit
from app.modules.fabric.models import FabricRoll
from app.modules.operations.models import FabricCut, FabricQuote, ProductionEvent
from app.modules.operations.schemas import CutCreate
from app.modules.production.models import ProductionOrder

STAGES = [
    "NEGOTIATION",
    "MATERIAL_READY",
    "CUTTING",
    "SEWING",
    "PRINTING",
    "QUALITY",
    "READY_TO_STOCK",
    "COMPLETED",
]


def event(db: Session, order: ProductionOrder, stage: str, actor: int, note: str = "") -> None:
    db.add(ProductionEvent(production_order_id=order.id, stage=stage, actor_id=actor, note=note))
    audit(db, actor, "production." + stage.lower(), str(order.id), note)


def locked_order(db: Session, order_id: int) -> ProductionOrder:
    order = db.scalar(
        select(ProductionOrder).where(ProductionOrder.id == order_id).with_for_update()
    )
    if order is None:
        raise NotFoundError("La confección no existe.")
    if order.status in {"CANCELLED", "COMPLETED"}:
        raise ConflictError("La confección está cerrada.")
    return order


def cut_totals(db: Session, order_id: int, fabric_id: int) -> Decimal:
    return Decimal(
        db.scalar(
            select(func.coalesce(func.sum(FabricCut.net_meters), 0))
            .join(FabricRoll, FabricCut.roll_id == FabricRoll.id)
            .where(FabricCut.production_order_id == order_id, FabricRoll.fabric_id == fabric_id)
        )
    )


def record_cut(db: Session, data: CutCreate, actor: int) -> FabricCut:
    order = locked_order(db, data.production_order_id)
    if order.workflow_stage not in {"MATERIAL_READY", "CUTTING"}:
        raise ConflictError("Confirma la disponibilidad de materiales antes del corte.")
    roll = db.scalar(select(FabricRoll).where(FabricRoll.id == data.roll_id).with_for_update())
    if roll is None or not roll.is_active:
        raise NotFoundError("El rollo no está disponible.")
    material = next((m for m in order.materials if m.fabric_id == roll.fabric_id), None)
    if material is None:
        raise ConflictError("El rollo no pertenece a las telas planificadas.")
    limit = material.required_meters.quantize(Decimal("0.01"), rounding=ROUND_CEILING)
    if cut_totals(db, order.id, roll.fabric_id) + data.net_meters > limit:
        raise ConflictError("El corte neto supera los metros planificados para esta tela.")
    total = data.net_meters + data.waste_meters + data.remnant_meters
    if total > roll.remaining_meters:
        raise ConflictError("El corte, la merma y el retazo superan el saldo del rollo.")
    roll.remaining_meters -= total
    cut = FabricCut(**data.model_dump(), created_by=actor)
    db.add(cut)
    db.flush()
    if data.remnant_meters > 0:
        remnant = FabricRoll(
            fabric_id=roll.fabric_id,
            code=f"RET-{cut.id}",
            length_meters=data.remnant_meters,
            remaining_meters=data.remnant_meters,
            cost_per_meter=roll.cost_per_meter,
        )
        db.add(remnant)
        db.flush()
        cut.remnant_roll_id = remnant.id
    if roll.cost_per_meter is not None:
        material.estimated_cost = (material.estimated_cost or Decimal("0")) + (
            data.net_meters + data.waste_meters
        ) * roll.cost_per_meter
    order.status, order.workflow_stage = "IN_PROGRESS", "CUTTING"
    order.started_at = order.started_at or datetime.now(timezone.utc)
    event(
        db,
        order,
        "CUTTING",
        actor,
        (f"Rollo {roll.code}: neto {data.net_meters} m, "
         f"merma {data.waste_meters} m, retazo {data.remnant_meters} m"),
    )
    db.commit()
    return cut


def advance(db: Session, order_id: int, actor: int, note: str) -> ProductionOrder:
    order = locked_order(db, order_id)
    stage = order.workflow_stage
    if stage == "NEGOTIATION":
        for material in order.materials:
            available = db.scalar(
                select(func.coalesce(func.sum(FabricRoll.remaining_meters), 0)).where(
                    FabricRoll.fabric_id == material.fabric_id, FabricRoll.is_active.is_(True)
                )
            )
            if available < material.required_meters:
                raise ConflictError("Falta recibir tela suficiente para la confección.")
        next_stage = "MATERIAL_READY"
    elif stage == "CUTTING":
        for material in order.materials:
            if cut_totals(db, order.id, material.fabric_id) < material.required_meters:
                raise ConflictError(
                    "Completa los cortes netos planificados antes de pasar a costura."
                )
        next_stage = "SEWING"
    elif stage in {"SEWING", "PRINTING", "QUALITY"}:
        next_stage = STAGES[STAGES.index(stage) + 1]
    else:
        raise ConflictError("Registra el corte o el ingreso a almacén para continuar.")
    order.workflow_stage = next_stage
    event(db, order, next_stage, actor, note)
    db.commit()
    return order


def quote_action(db: Session, quote_id: int, action: str, actor: int) -> FabricQuote:
    quote = db.scalar(select(FabricQuote).where(FabricQuote.id == quote_id).with_for_update())
    if quote is None:
        raise NotFoundError("La cotización no existe.")
    order = locked_order(db, quote.production_order_id)
    if order.workflow_stage != "NEGOTIATION":
        raise ConflictError("La negociación ya está cerrada para esta confección.")
    if action == "purchase" and quote.status == "OPEN":
        quote.status = "PURCHASED"
    elif action == "receive" and quote.status == "PURCHASED":
        roll = FabricRoll(
            fabric_id=quote.fabric_id,
            code=f"COMPRA-{quote.id}",
            length_meters=quote.meters,
            remaining_meters=quote.meters,
            cost_per_meter=quote.price_per_meter,
        )
        db.add(roll)
        db.flush()
        quote.received_roll_id, quote.status = roll.id, "RECEIVED"
    elif action == "cancel" and quote.status in {"OPEN", "PURCHASED"}:
        quote.status = "CANCELLED"
    else:
        raise ConflictError("La cotización no admite esta operación.")
    event(db, order, "NEGOTIATION", actor, f"Cotización {quote.id}: {quote.status}")
    db.commit()
    return quote
