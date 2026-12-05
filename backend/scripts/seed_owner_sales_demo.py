"""Ventas históricas de demostración para el resumen del dueño (solo desarrollo)."""

import argparse
import json
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import String, cast, func, select, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db import registry  # noqa: F401
from app.db.session import engine
from app.modules.auth.models import AuditEvent, User
from app.modules.catalog.models import Product, ProductVariant
from app.modules.inventory.models import Inventory, InventoryMovement
from app.modules.pricing.models import PriceList, ProductPrice
from app.modules.sales import schemas, service
from app.modules.sales.models import Customer, Order, OrderItem, Sale

MARKER = "[DEMO OWNER DASHBOARD V1]"
LIMA = timezone(timedelta(hours=-5))


def month_window(through: str) -> list[str]:
    end = datetime.strptime(through, "%Y-%m")
    return [f"{(end.year * 12 + end.month - 1 - offset) // 12:04d}-"
            f"{(end.year * 12 + end.month - 1 - offset) % 12 + 1:02d}"
            for offset in range(5, -1, -1)]


def run(through: str, apply: bool) -> dict:
    if get_settings().ENVIRONMENT != "development":
        raise RuntimeError("La simulación solo se permite en desarrollo.")
    months = month_window(through)
    with engine.begin() as connection:
        # Los commits de los servicios usan savepoints; el lote completo es atómico.
        with Session(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False) as db:
            db.execute(text("SELECT pg_advisory_xact_lock(89423106)"))
            existing = list(db.scalars(select(Order).where(Order.notes.startswith(MARKER))))
            stock_before = db.scalar(select(func.sum(Inventory.quantity))) or 0
            if existing:
                expected = {f"DEMO-D-{month.replace('-', '')[2:]}-{n:02d}"
                            for index, month in enumerate(months, 1) for n in range(1, index + 1)}
                if {order.code for order in existing} != expected or any(order.status != "COMPLETED" for order in existing):
                    raise RuntimeError("Ya existe una simulación distinta o incompleta. No se agregaron ventas.")
                if db.scalar(select(func.count(Sale.id)).where(Sale.order_id.in_([o.id for o in existing]))) != 21:
                    raise RuntimeError("La simulación existente requiere revisión de sus ventas.")
                corrections = 0
                for order in existing:
                    amount = sum((item.unit_price * item.quantity for item in order.items), Decimal("0"))
                    sale = db.scalar(select(Sale).where(Sale.order_id == order.id))
                    if amount <= 0:
                        raise RuntimeError("Una venta demo no tiene líneas con precio. Revisar manualmente.")
                    if order.total != amount or sale.total != amount:
                        corrections += 1
                        if apply:
                            order.total = sale.total = amount
                if corrections:
                    if apply:
                        actor_id = db.scalar(select(User.id).where(User.username == "dueno"))
                        db.add(AuditEvent(actor_id=actor_id, action="demo.owner_sales.reconcile", target="owner-dashboard-v1",
                                          detail=f"Importes de {corrections} ventas demo recalculados desde sus líneas. Sin movimientos de stock."))
                        db.commit()
                    return {"status": "reconciled" if apply else "needs_reconciliation", "sales": 21,
                            "corrected_totals": corrections, "stock": stock_before}
                return {"status": "already_applied", "sales": 21, "stock": stock_before}

            price_list = db.scalar(select(PriceList).where(PriceList.code == "MINORISTA", PriceList.is_active.is_(True)))
            actor = db.scalar(select(User).where(User.username == "dueno", User.is_active.is_(True)))
            if not price_list or not actor or not any(role.code == "DUENO" for role in actor.roles):
                raise RuntimeError("Se necesita el dueño y una lista minorista activa.")
            rows = db.execute(select(ProductVariant, ProductPrice.price, Inventory.quantity)
                              .join(Product, Product.id == ProductVariant.product_id)
                              .join(ProductPrice, ProductPrice.variant_id == ProductVariant.id)
                              .join(Inventory, Inventory.variant_id == ProductVariant.id)
                              .where(Product.is_active.is_(True), ProductVariant.is_active.is_(True),
                                     ProductPrice.price_list_id == price_list.id, Inventory.quantity >= 2)
                              .order_by(Product.sku, ProductVariant.id)).all()
            groups = defaultdict(list)
            for variant, price, stock in rows:
                groups[variant.product_id].append((variant, price, stock))
            candidates = [group[index] for index in range(max((len(g) for g in groups.values()), default=0))
                          for group in groups.values() if index < len(group)]
            if len(candidates) < 21:
                raise RuntimeError("Se necesitan 21 variantes distintas con stock para conservar existencias.")
            plan, offset = [], 0
            for number, month in enumerate(months, 1):
                chosen = candidates[offset:offset + number]
                plan.append((month, chosen, sum((price for _, price, _ in chosen), Decimal("0"))))
                offset += number
            totals = [total for _, _, total in plan]
            if any(current <= previous for previous, current in zip(totals, totals[1:])):
                raise RuntimeError("Con los precios actuales el plan no crece cada mes. Revisar antes de aplicarlo.")
            result = {"months": [{"month": month, "sales": len(chosen), "total": str(total)}
                                 for month, chosen, total in plan], "units": 21,
                      "variants": 21, "maximum_units_per_variant": 1,
                      "stock_before": stock_before, "stock_after": stock_before - 21}
            if not apply:
                return {"status": "dry_run", **result}

            clients = []
            first_date = datetime.strptime(months[0], "%Y-%m").replace(day=1, tzinfo=LIMA)
            for index in range(1, 7):
                client = Customer(name=f"Cliente demo {index:02d}", doc_type="DEMO",
                                  doc_number=f"OWNER-DEMO-{index:02d}", created_at=first_date)
                db.add(client)
                clients.append(client)
            db.flush()
            for month_index, (month, chosen, _) in enumerate(plan):
                for index, (variant, unit_price, _) in enumerate(chosen, 1):
                    sale_date = datetime.strptime(month, "%Y-%m").replace(day=3 + index * 3, hour=12, tzinfo=LIMA)
                    if sale_date > datetime.now(LIMA):
                        raise RuntimeError("La simulación no puede crear ventas futuras.")
                    created = service.create_order(db, schemas.OrderCreate(
                        code=f"DEMO-D-{month.replace('-', '')[2:]}-{index:02d}",
                        customer_id=clients[(month_index + index - 1) % 6].id,
                        price_list_id=price_list.id,
                        notes=f"{MARKER} Venta simulada para pruebas; no representa una transacción comercial real.",
                    ), actor.id)
                    detail = service.add_item(db, created.id, schemas.ItemCreate(variant_id=variant.id, quantity=1))
                    if detail.total != unit_price:
                        raise RuntimeError("El importe del pedido no coincide con sus líneas. Se revierte la simulación.")
                    service.confirm_order(db, created.id, actor.id)
                    service.complete_order(db, created.id, actor.id)
                    order = db.get(Order, created.id)
                    sale = db.scalar(select(Sale).where(Sale.order_id == created.id))
                    order.created_at = order.confirmed_at = order.completed_at = sale_date
                    sale.created_at = sale_date
                    # Los movimientos mantienen la fecha real de registro y su trazabilidad.
                    db.flush()
            used = db.execute(select(OrderItem.variant_id, func.sum(OrderItem.quantity))
                              .join(Order, Order.id == OrderItem.order_id)
                              .where(Order.notes.startswith(MARKER)).group_by(OrderItem.variant_id)).all()
            stock_after = db.scalar(select(func.sum(Inventory.quantity)))
            if len(used) != 21 or max(quantity for _, quantity in used) > 2 or stock_after != stock_before - 21:
                raise RuntimeError("Falló la validación del stock. Se revierte toda la simulación.")
            movements = db.scalar(select(func.count(InventoryMovement.id)).where(
                InventoryMovement.movement_type == "SALE",
                InventoryMovement.reference_id.in_(select(cast(Order.id, String)).where(Order.notes.startswith(MARKER))),
            ))
            if movements != 21:
                raise RuntimeError("Faltan movimientos de venta. Se revierte la simulación.")
            db.add(AuditEvent(actor_id=actor.id, action="demo.owner_sales.seed", target="owner-dashboard-v1",
                              detail=f"21 ventas simuladas de {months[0]} a {months[-1]}, 21 variantes, una unidad por variante."))
            db.commit()
            return {"status": "applied", **result}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--through-month", required=True, help="Último mes: YYYY-MM")
    parser.add_argument("--apply-demo-sales", action="store_true", help="Sin esta opción solo muestra el plan.")
    args = parser.parse_args()
    print(json.dumps(run(args.through_month, args.apply_demo_sales), ensure_ascii=False))
