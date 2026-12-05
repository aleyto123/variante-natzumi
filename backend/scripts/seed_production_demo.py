"""Seis confecciones demo: flujo real, atómico e idempotente, solo desarrollo.

Vista previa: python scripts/seed_production_demo.py
Aplicar: python scripts/seed_production_demo.py --apply-demo-production
No se ejecuta durante el arranque ni cambia permisos, ventas o productos.
"""

import argparse
import json
from decimal import Decimal

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db import registry  # noqa: F401
from app.db.session import engine
from app.modules.auth.accounts import audit
from app.modules.auth.models import User
from app.modules.catalog.models import Product, ProductVariant
from app.modules.fabric import schemas as fabric_schemas, service as fabric_service
from app.modules.fabric.models import Fabric, FabricConsumption, FabricRoll
from app.modules.inventory.models import Inventory, InventoryMovement
from app.modules.operations import service as workflow
from app.modules.operations.schemas import CutCreate
from app.modules.production import schemas, service
from app.modules.production.models import ProductionOrder

MARKER = "[DEMO PRODUCTION V1]"
PREFIX = "DEMO-CONF-"
# Etapa final, unidades y consumo ilustrativo por unidad. No es una ficha técnica real.
TARGETS = (
    ("NEGOTIATION", 2, "1.00"),
    ("MATERIAL_READY", 3, "0.60"),
    ("CUTTING", 2, "1.20"),
    ("SEWING", 2, "1.00"),
    ("QUALITY", 2, "1.40"),
    ("COMPLETED", 1, "0.60"),
)


def summary(db: Session, orders: list[ProductionOrder], status: str) -> dict:
    return {"status": status, "orders": [
        {"code": order.code, "variant_id": order.variant_id, "quantity": order.quantity,
         "stage": order.workflow_stage, "status": order.status}
        for order in sorted(orders, key=lambda order: order.code)
    ], "completed": sum(order.status == "COMPLETED" for order in orders),
        "stock": db.scalar(select(func.coalesce(func.sum(Inventory.quantity), 0)))}


def run(apply: bool = False) -> dict:
    if get_settings().ENVIRONMENT != "development":
        raise RuntimeError("Esta simulación solo se permite en desarrollo.")
    with engine.begin() as connection:
        # Los commits de los servicios quedan dentro de la transacción externa.
        with Session(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False) as db:
            db.execute(text("SELECT pg_advisory_xact_lock(89423107)"))
            expected = {f"{PREFIX}{index:02d}" for index in range(1, 7)}
            existing = list(db.scalars(select(ProductionOrder).where(
                ProductionOrder.code.in_(expected) | ProductionOrder.notes.startswith(MARKER))))
            if existing:
                if {order.code for order in existing} != expected or any(
                    not (order.notes or "").startswith(MARKER) for order in existing
                ):
                    raise RuntimeError("La simulación está incompleta o sus códigos están ocupados. No se modificó nada.")
                # Conservar cualquier avance posterior que haga el trabajador.
                return summary(db, existing, "already_applied")

            actor = db.scalar(select(User).where(User.username == "dueno", User.is_active.is_(True)))
            if not actor or not any(role.code == "DUENO" for role in actor.roles):
                raise RuntimeError("Se necesita un dueño activo para auditar la demostración.")
            products = list(db.scalars(select(Product).where(Product.is_active.is_(True)).order_by(Product.id)))
            chosen = []
            for product in products:
                for variant in sorted(product.variants, key=lambda variant: variant.id):
                    if variant.is_active and not db.scalar(select(FabricConsumption.id).where(
                        FabricConsumption.variant_id == variant.id).limit(1)):
                        chosen.append((product, variant))
                        break
                if len(chosen) == 6:
                    break
            if len(chosen) != 6:
                raise RuntimeError("Se necesitan seis productos distintos con variantes sin ficha de consumo. No se cambió ninguna ficha existente.")
            for index in range(1, 7):
                if db.scalar(select(Fabric.id).where(Fabric.code == f"{PREFIX}TELA-{index:02d}")) or db.scalar(
                    select(FabricRoll.id).where(FabricRoll.code == f"{PREFIX}ROLLO-{index:02d}")
                ):
                    raise RuntimeError("Ya existe un material con códigos reservados para la demostración.")

            plan = [{"code": f"{PREFIX}{index:02d}", "product": product.name,
                     "variant_id": variant.id, "stage": stage, "quantity": quantity}
                    for index, ((product, variant), (stage, quantity, _)) in enumerate(zip(chosen, TARGETS), 1)]
            if not apply:
                return {"status": "preview", "orders": plan, "completed": 1, "stock_delta": 1}

            stock_before = {variant.id: db.scalar(select(Inventory.quantity).where(
                Inventory.variant_id == variant.id)) or 0 for _, variant in chosen}
            orders = []
            for index, ((product, variant), (target, quantity, meters)) in enumerate(zip(chosen, TARGETS), 1):
                fabric = fabric_service.create_fabric(db, fabric_schemas.FabricCreate(
                    code=f"{PREFIX}TELA-{index:02d}", name=f"DEMO · Material para {product.name}"[:150],
                    fabric_type="Material de demostración", color=variant.color, supplier="Demostración local"))
                fabric_service.create_consumption(db, fabric_schemas.ConsumptionCreate(
                    variant_id=variant.id, fabric_id=fabric.id, meters_per_unit=Decimal(meters),
                    note=f"{MARKER} Consumo ilustrativo para probar el flujo; revisar antes de producción real."))
                order = service.create_order(db, schemas.OrderCreate(
                    code=f"{PREFIX}{index:02d}", variant_id=variant.id, quantity=quantity,
                    notes=f"{MARKER} Lote de demostración. Materiales y cantidades de prueba."), actor.id)
                orders.append(order)
                if target == "NEGOTIATION":
                    continue
                required = Decimal(meters) * quantity
                roll = fabric_service.create_roll(db, fabric.id, fabric_schemas.RollCreate(
                    code=f"{PREFIX}ROLLO-{index:02d}", length_meters=required + Decimal("1.00"),
                    cost_per_meter=Decimal("10.00")))
                workflow.advance(db, order.id, actor.id, f"{MARKER} Material de prueba disponible.")
                if target == "MATERIAL_READY":
                    continue
                workflow.record_cut(db, CutCreate(production_order_id=order.id, roll_id=roll.id,
                    net_meters=required, waste_meters=Decimal("0.05")), actor.id)
                while order.workflow_stage != target:
                    if order.workflow_stage == "READY_TO_STOCK":
                        service.complete_order(db, order.id, actor.id)
                    else:
                        workflow.advance(db, order.id, actor.id, f"{MARKER} Etapa de prueba registrada.")

            db.flush()
            for _, variant in chosen:
                expected_delta = 1 if variant.id == chosen[-1][1].id else 0
                after = db.scalar(select(Inventory.quantity).where(Inventory.variant_id == variant.id)) or 0
                if after != stock_before[variant.id] + expected_delta:
                    raise RuntimeError("El efecto en stock no coincide con la única unidad completada.")
            movements = list(db.scalars(select(InventoryMovement).where(
                InventoryMovement.reference_type == "production_order",
                InventoryMovement.reference_id.in_([str(order.id) for order in orders]))))
            if len(movements) != 1 or movements[0].quantity != 1 or sum(
                order.status == "COMPLETED" for order in orders
            ) != 1 or tuple(order.workflow_stage for order in orders) != tuple(target[0] for target in TARGETS):
                raise RuntimeError("No se cumplió el límite de una sola confección completada.")
            result = summary(db, orders, "applied")
            audit(db, actor.id, "demo.production.seed", "production-demo-v1", json.dumps(result))
            db.commit()
            return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply-demo-production", action="store_true")
    print(json.dumps(run(parser.parse_args().apply_demo_production), ensure_ascii=False))
