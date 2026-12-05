"""Pruebas unitarias de las reglas de inventario (sin BD).

Se prueba la clasificación de tipos OUTBOUND y validaciones de schemas.
La lógica transaccional se cubre en pruebas E2E contra PostgreSQL.
"""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.modules.inventory.models import MOVEMENT_TYPES
from app.modules.inventory.schemas import AdjustmentCreate
from app.modules.inventory.service import OUTBOUND_TYPES


def test_outbound_types_are_subset_of_valid_types() -> None:
    for t in OUTBOUND_TYPES:
        assert t in MOVEMENT_TYPES


def test_valid_movement_types() -> None:
    assert set(MOVEMENT_TYPES) == {
        "IN",
        "OUT",
        "ADJUSTMENT",
        "SALE",
        "PRODUCTION",
        "RETURN",
    }


def test_adjustment_requires_non_negative_quantity() -> None:
    with pytest.raises(ValidationError):
        AdjustmentCreate(variant_id=1, new_quantity=-1, reason="malo")


def test_adjustment_requires_reason() -> None:
    with pytest.raises(ValidationError):
        AdjustmentCreate(variant_id=1, new_quantity=5, reason="ab")  # type: ignore[arg-type]


def test_adjustment_valid() -> None:
    a = AdjustmentCreate(variant_id=1, new_quantity=10, reason="Stock inicial")
    assert a.new_quantity == 10
