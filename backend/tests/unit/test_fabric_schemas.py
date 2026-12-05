"""Pruebas unitarias de schemas del módulo telas (sin BD)."""

from __future__ import annotations

from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.modules.fabric.schemas import (
    ConsumptionCreate,
    FabricCreate,
    RollCreate,
)


def test_fabric_create_defaults_unit_to_metro() -> None:
    f = FabricCreate(code="TELA-01", name="Algodón")
    assert f.unit == "metro"
    assert f.is_active is True


def test_fabric_create_requires_code_and_name() -> None:
    with pytest.raises(ValidationError):
        FabricCreate(code="", name="")


def test_roll_create_requires_positive_length() -> None:
    with pytest.raises(ValidationError):
        RollCreate(code="R1", length_meters=Decimal("0"))


def test_roll_create_accepts_decimal_meters() -> None:
    r = RollCreate(code="R1", length_meters=Decimal("50.5"))
    assert r.length_meters == Decimal("50.5")
    # remaining por defecto es None (el service lo llena con length).
    assert r.remaining_meters is None


def test_consumption_requires_positive_meters() -> None:
    with pytest.raises(ValidationError):
        ConsumptionCreate(variant_id=1, fabric_id=1, meters_per_unit=Decimal("-1"))
