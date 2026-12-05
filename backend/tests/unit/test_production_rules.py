"""Pruebas unitarias de reglas de producción (sin BD)."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.modules.production.models import PRODUCTION_STATUSES
from app.modules.production.schemas import OrderCancel, OrderCreate


def test_production_statuses() -> None:
    assert set(PRODUCTION_STATUSES) == {
        "PLANNED",
        "IN_PROGRESS",
        "COMPLETED",
        "CANCELLED",
    }


def test_order_create_requires_positive_quantity() -> None:
    with pytest.raises(ValidationError):
        OrderCreate(variant_id=1, quantity=0)


def test_order_create_valid() -> None:
    o = OrderCreate(variant_id=1, quantity=10)
    assert o.quantity == 10
    assert o.code is None


def test_cancel_requires_reason() -> None:
    with pytest.raises(ValidationError):
        OrderCancel(reason="ab")  # type: ignore[arg-type]


def test_cancel_valid() -> None:
    c = OrderCancel(reason="Reducir lote por baja demanda")
    assert "Reducir" in c.reason
