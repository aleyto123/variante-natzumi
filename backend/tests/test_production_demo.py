"""Carga demo de confecciones, probada en un esquema PostgreSQL aislado."""

import unittest
import uuid
from contextlib import contextmanager
from types import SimpleNamespace
from unittest.mock import patch

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.db import registry  # noqa: F401
from app.db.base import Base
from app.db.session import engine
from app.modules.auth.models import Role, User
from app.modules.catalog.models import Product, ProductVariant
from app.modules.fabric.models import Fabric, FabricConsumption, FabricRoll
from app.modules.inventory.models import Inventory, InventoryMovement
from app.modules.inventory.service import apply_movement
from app.modules.operations.models import FabricCut, ProductionEvent
from app.modules.production.models import ProductionOrder
from scripts import seed_production_demo as seed


class ProductionDemoTests(unittest.TestCase):
    def setUp(self):
        self.connection = engine.connect()
        self.transaction = self.connection.begin()
        schema = "test_production_demo_" + uuid.uuid4().hex
        self.connection.execute(text(f'CREATE SCHEMA "{schema}"'))
        self.connection.execute(text(f'SET LOCAL search_path TO "{schema}"'))
        Base.metadata.create_all(self.connection)
        self.db = Session(bind=self.connection, join_transaction_mode="create_savepoint", expire_on_commit=False)
        self.owner = User(username="dueno", email="owner@example.test", full_name="Dueño",
                          password_hash="unused-test-hash", roles=[Role(code="DUENO", name="Dueño")])
        self.db.add(self.owner)
        self.db.commit()
        self.engine_patch = patch.object(seed, "engine", SimpleNamespace(begin=self.atomic_connection))
        self.engine_patch.start()

    @contextmanager
    def atomic_connection(self):
        with self.connection.begin_nested():
            yield self.connection

    def tearDown(self):
        self.engine_patch.stop()
        self.db.close()
        self.transaction.rollback()
        self.connection.close()

    def catalogue(self, count=6):
        for index in range(count):
            product = Product(sku=f"test-demo-{index}", name=f"Prenda {index}")
            self.db.add(product)
            self.db.flush()
            variant = ProductVariant(product_id=product.id, sku=f"test-demo-{index}-4", size="4", color="Lila")
            self.db.add(variant)
            self.db.flush()
            apply_movement(self.db, variant_id=variant.id, movement_type="IN", quantity=10, user_id=self.owner.id)
        self.db.commit()

    def count(self, model):
        return self.db.scalar(select(func.count()).select_from(model))

    def test_preview_does_not_write(self):
        self.catalogue()
        result = seed.run()
        self.assertEqual(result["status"], "preview")
        self.assertEqual(len(result["orders"]), 6)
        self.assertEqual(self.count(ProductionOrder), 0)
        self.assertEqual(self.count(Fabric), 0)
        self.assertEqual(self.db.scalar(select(func.sum(Inventory.quantity))), 60)

    def test_six_stages_one_completion_and_idempotence(self):
        self.catalogue()
        result = seed.run(True)
        self.assertEqual(result["completed"], 1)
        self.assertEqual([item["stage"] for item in result["orders"]], [item[0] for item in seed.TARGETS])
        self.assertEqual(result["stock"], 61)
        self.assertEqual(self.count(FabricCut), 4)
        self.assertGreaterEqual(self.db.scalar(select(func.min(FabricRoll.remaining_meters))), 0)
        movements = list(self.db.scalars(select(InventoryMovement).where(InventoryMovement.movement_type == "PRODUCTION")))
        self.assertEqual([movement.quantity for movement in movements], [1])
        counts = {model: self.count(model) for model in [ProductionOrder, Fabric, FabricRoll, FabricConsumption, FabricCut, ProductionEvent, InventoryMovement]}
        again = seed.run(True)
        self.assertEqual(again["status"], "already_applied")
        self.assertEqual(again["stock"], 61)
        self.assertEqual(counts, {model: self.count(model) for model in counts})

    def test_failure_rolls_back_all_service_commits(self):
        self.catalogue()
        with patch.object(seed.service, "complete_order", side_effect=RuntimeError("fallo simulado")):
            with self.assertRaisesRegex(RuntimeError, "fallo simulado"):
                seed.run(True)
        for model in [ProductionOrder, Fabric, FabricRoll, FabricConsumption, FabricCut, ProductionEvent]:
            self.assertEqual(self.count(model), 0)
        self.assertEqual(self.db.scalar(select(func.sum(Inventory.quantity))), 60)
        self.assertEqual(self.count(InventoryMovement), 6)

    def test_missing_products_prevents_partial_seed(self):
        self.catalogue(5)
        with self.assertRaisesRegex(RuntimeError, "seis productos"):
            seed.run(True)
        self.assertEqual(self.count(ProductionOrder), 0)
        self.assertEqual(self.count(Fabric), 0)
        self.assertEqual(self.db.scalar(select(func.sum(Inventory.quantity))), 50)


if __name__ == "__main__":
    unittest.main()
