"""Regresión del resumen y la simulación, en un esquema PostgreSQL aislado.

Ejecutar desde backend: python -m unittest tests.test_owner_dashboard -v
"""

import unittest
import uuid
from contextlib import nullcontext
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.db import registry  # noqa: F401
from app.db.base import Base
from app.db.session import engine
from app.modules.auth.models import Role, User
from app.modules.catalog.models import Product, ProductVariant
from app.modules.inventory.models import Inventory, InventoryMovement
from app.modules.inventory.service import apply_movement
from app.modules.operations.reports import overview, owner_search
from app.modules.pricing.models import PriceList, ProductPrice
from app.modules.sales import schemas, service
from app.modules.sales.models import Customer, Order, Sale
from scripts import seed_owner_sales_demo as seed


class OwnerDashboardTests(unittest.TestCase):
    def setUp(self):
        self.connection = engine.connect()
        self.transaction = self.connection.begin()
        schema = "test_owner_" + uuid.uuid4().hex
        self.connection.execute(text(f'CREATE SCHEMA "{schema}"'))
        self.connection.execute(text(f'SET LOCAL search_path TO "{schema}"'))
        Base.metadata.create_all(self.connection)
        self.db = Session(bind=self.connection, join_transaction_mode="create_savepoint", expire_on_commit=False)
        role = Role(code="DUENO", name="Dueño")
        self.owner = User(username="dueno", email="owner@example.test", full_name="Dueño", password_hash="unused-test-hash", roles=[role])
        self.prices = PriceList(code="MINORISTA", name="Minorista", currency="PEN")
        self.db.add_all([self.owner, self.prices])
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.transaction.rollback()
        self.connection.close()

    def catalogue(self, count=24):
        variants = []
        for index in range(count):
            product = Product(sku=f"demo-{index:02d}", name=f"Prenda de prueba {index:02d}")
            self.db.add(product)
            self.db.flush()
            variant = ProductVariant(product_id=product.id, sku=f"demo-{index:02d}-T4", size="4", color="Lila")
            self.db.add(variant)
            self.db.flush()
            apply_movement(self.db, variant_id=variant.id, movement_type="IN", quantity=10, user_id=self.owner.id)
            self.db.add(ProductPrice(variant_id=variant.id, price_list_id=self.prices.id, price=Decimal("10.00")))
            variants.append(variant)
        self.db.commit()
        return variants

    def test_totals_follow_current_lines_even_when_relationship_was_cached(self):
        variant = self.catalogue(1)[0]
        order = service.create_order(self.db, schemas.OrderCreate(price_list_id=self.prices.id), self.owner.id)
        self.assertEqual(self.db.get(Order, order.id).items, [])
        detail = service.add_item(self.db, order.id, schemas.ItemCreate(variant_id=variant.id, quantity=2))
        self.assertEqual(detail.total, Decimal("20.00"))
        service.confirm_order(self.db, order.id, self.owner.id)
        self.assertEqual(self.db.scalar(select(Sale.total)), Decimal("20.00"))
        self.assertEqual(self.db.scalar(select(Inventory.quantity)), 8)
        other = service.create_order(self.db, schemas.OrderCreate(price_list_id=self.prices.id), self.owner.id)
        detail = service.add_item(self.db, other.id, schemas.ItemCreate(variant_id=variant.id, quantity=1))
        emptied = service.remove_item(self.db, other.id, detail.items[0].id)
        self.assertEqual(emptied.total, Decimal("0.00"))

    def test_seed_is_atomic_idempotent_and_uses_one_unit_per_variant(self):
        self.catalogue()
        now = datetime.now(seed.LIMA)
        previous = (now.replace(day=1) - timedelta(days=1)).strftime("%Y-%m")
        with patch.object(seed, "engine", SimpleNamespace(begin=lambda: nullcontext(self.connection))):
            result = seed.run(previous, True)
            again = seed.run(previous, True)
        self.assertEqual(result["status"], "applied")
        self.assertEqual(again["status"], "already_applied")
        self.assertEqual(self.db.scalar(select(func.count(Sale.id))), 21)
        self.assertEqual(self.db.scalar(select(func.sum(Sale.total))), Decimal("210.00"))
        self.assertEqual(self.db.scalar(select(func.sum(Inventory.quantity))), 219)
        self.assertEqual(self.db.scalar(select(func.min(Inventory.quantity))), 9)
        self.assertEqual(self.db.scalar(select(func.count(InventoryMovement.id)).where(InventoryMovement.movement_type == "SALE")), 21)

    def test_incomplete_catalogue_rolls_back_without_sales_or_customers(self):
        self.catalogue(4)
        with patch.object(seed, "engine", SimpleNamespace(begin=lambda: nullcontext(self.connection))):
            with self.assertRaisesRegex(RuntimeError, "21 variantes"):
                seed.run("2026-11", True)
        self.assertEqual(self.db.scalar(select(func.count(Sale.id))), 0)
        self.assertEqual(self.db.scalar(select(func.count(Customer.id))), 0)
        self.assertEqual(self.db.scalar(select(func.sum(Inventory.quantity))), 40)

    def test_months_use_lima_timezone_and_fill_empty_months(self):
        now = datetime.now(timezone(timedelta(hours=-5)))
        first = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        for index, (date, amount) in enumerate([(first - timedelta(hours=2), "40.00"), (first + timedelta(hours=12), "60.00")]):
            order = Order(code=f"T-{index}", status="COMPLETED", total=Decimal(amount), created_at=date)
            self.db.add(order)
            self.db.flush()
            self.db.add(Sale(order_id=order.id, total=Decimal(amount), created_at=date))
        self.db.flush()
        data = overview(db=self.db, _=None, months=6)["data"]
        self.assertEqual(len(data["monthly"]), 6)
        self.assertEqual([row["count"] for row in data["monthly"]], [0, 0, 0, 0, 1, 1])
        self.assertEqual(data["sales_month"], Decimal("60.00"))
        self.assertEqual(data["sales_growth_percent"], Decimal("50"))

    def test_owner_search_returns_matching_products(self):
        self.catalogue(1)
        results = owner_search(q="prueba", db=self.db, _=None)["data"]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["type"], "Producto")
        self.assertIn("/admin/productos/", results[0]["href"])


if __name__ == "__main__":
    unittest.main()
