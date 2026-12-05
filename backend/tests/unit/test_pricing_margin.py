"""Pruebas unitarias del cálculo de margen (sin BD)."""

from __future__ import annotations

from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.modules.pricing.schemas import PriceUpsert
from app.modules.pricing.service import compute_margin


def test_margin_basic() -> None:
    # (100 - 60) / 100 * 100 = 40.00
    assert compute_margin(Decimal("100"), Decimal("60")) == Decimal("40.00")


def test_margin_rounding() -> None:
    # (59.90 - 30) / 59.90 * 100 = 49.9165... -> 49.92
    assert compute_margin(Decimal("59.90"), Decimal("30")) == Decimal("49.92")


def test_margin_none_without_cost() -> None:
    assert compute_margin(Decimal("50"), None) is None


def test_margin_zero_price_is_none() -> None:
    assert compute_margin(Decimal("0"), Decimal("10")) is None


def test_price_upsert_requires_positive_price() -> None:
    with pytest.raises(ValidationError):
        PriceUpsert(price=Decimal("0"))


def test_price_upsert_rejects_negative_cost() -> None:
    with pytest.raises(ValidationError):
        PriceUpsert(price=Decimal("10"), cost=Decimal("-1"))
