"""Dos proveedores y cotizaciones demo. Vista previa por defecto; solo desarrollo."""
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
from app.modules.auth.schemas import CurrentUser
from app.modules.fabric.models import FabricRoll
from app.modules.inventory.models import Inventory
from app.modules.operations.models import FabricQuote, Supplier
from app.modules.operations.router import add_quote, add_supplier
from app.modules.operations.schemas import QuoteCreate, SupplierCreate
from app.modules.production.models import ProductionOrder

MARKER = "[DEMO PURCHASING V1]"
OFFERS = (("DEMO · Textiles Aurora", "18.50", "Entrega referencial: 2 días. Pago al recibir."),
          ("DEMO · Tejidos Arcoíris", "20.00", "Entrega referencial: 1 día. Pago al contado."))


def balances(db):
    return (list(db.execute(select(Inventory.variant_id, Inventory.quantity).order_by(Inventory.variant_id))),
            list(db.execute(select(FabricRoll.id, FabricRoll.remaining_meters).order_by(FabricRoll.id))),
            list(db.execute(select(ProductionOrder.id, ProductionOrder.status, ProductionOrder.workflow_stage).order_by(ProductionOrder.id))))


def run(apply=False):
    if get_settings().ENVIRONMENT != "development":
        raise RuntimeError("La carga demo solo está permitida en desarrollo.")
    with engine.begin() as connection:
        with Session(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False) as db:
            db.execute(text("SELECT pg_advisory_xact_lock(89423108)"))
            existing = list(db.scalars(select(FabricQuote).where(FabricQuote.notes.startswith(MARKER))))
            if existing:
                names = {db.get(Supplier, quote.supplier_id).name for quote in existing}
                if len(existing) != 2 or names != {offer[0] for offer in OFFERS}:
                    raise RuntimeError("Hay una carga demo incompleta. No se modificó nada.")
                return {"status": "already_applied", "quotes": len(existing)}
            owner = db.scalar(select(User).where(User.username == "dueno", User.is_active.is_(True)))
            if not owner or not any(role.code == "DUENO" for role in owner.roles):
                raise RuntimeError("Se necesita un dueño activo para auditar la carga.")
            actor = CurrentUser(id=owner.id, username=owner.username, email=owner.email, full_name=owner.full_name,
                                roles=[role.code for role in owner.roles], permissions=list({p.code for role in owner.roles for p in role.permissions}))
            if "purchasing:write" not in actor.permissions:
                raise RuntimeError("El dueño no tiene permiso de compras.")
            order = db.scalar(select(ProductionOrder).where(ProductionOrder.code == "DEMO-CONF-01").with_for_update())
            if not order or order.status != "PLANNED" or order.workflow_stage != "NEGOTIATION" or len(order.materials) != 1:
                raise RuntimeError("Se necesita DEMO-CONF-01 en negociación con una tela planificada.")
            if db.scalar(select(Supplier.id).where(Supplier.name.in_([offer[0] for offer in OFFERS])).limit(1)):
                raise RuntimeError("Ya existe un proveedor con uno de los nombres demo; no se sobrescribió.")
            meters = order.materials[0].required_meters
            plan = [{"supplier": name, "meters": str(meters), "price_per_meter": price,
                     "total": str(meters * Decimal(price)), "status": "OPEN"} for name, price, _ in OFFERS]
            if not apply:
                return {"status": "preview", "batch": order.code, "offers": plan}
            before = balances(db)
            for name, price, terms in OFFERS:
                supplier = add_supplier(SupplierCreate(name=name, notes=f"{MARKER} Proveedor ficticio, sin contacto real."), db=db, _=actor)["data"]
                add_quote(QuoteCreate(production_order_id=order.id, supplier_id=supplier["id"],
                    fabric_id=order.materials[0].fabric_id, meters=meters, price_per_meter=Decimal(price),
                    notes=f"{MARKER} {terms} Cotización ficticia; no es una compra."), db=db, user=actor)
            db.flush()
            if balances(db) != before:
                raise RuntimeError("La carga alteró existencias o etapas; se revertirá completa.")
            audit(db, owner.id, "demo.purchasing.seed", "purchasing-demo-v1", "Dos proveedores ficticios y dos cotizaciones abiertas. Sin compra ni recepción.")
            db.commit()
            return {"status": "applied", "batch": order.code, "offers": plan,
                    "stock": db.scalar(select(func.sum(Inventory.quantity)))}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply-demo-purchasing", action="store_true")
    print(json.dumps(run(parser.parse_args().apply_demo_purchasing), ensure_ascii=False))
