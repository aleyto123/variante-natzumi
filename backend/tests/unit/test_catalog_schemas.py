"""Pruebas unitarias de los schemas del catálogo (sin BD)."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.modules.catalog.schemas import (
    CategoryCreate,
    ProductCreate,
    VariantCreate,
)


def test_category_create_requires_name_and_slug() -> None:
    with pytest.raises(ValidationError):
        CategoryCreate(name="", slug="")  # type: ignore[arg-type]


def test_product_create_valid() -> None:
    p = ProductCreate(sku="POLO-001", name="Polo Básico")
    assert p.sku == "POLO-001"
    assert p.is_active is True


def test_product_create_rejects_empty_sku() -> None:
    with pytest.raises(ValidationError):
        ProductCreate(sku="", name="X")


def test_variant_create_valid() -> None:
    v = VariantCreate(sku="POLO-001-4-ROJO", size="4", color="ROJO")
    assert v.size == "4"
    assert v.color == "ROJO"


def test_product_update_partial_allows_only_some_fields() -> None:
    from app.modules.catalog.schemas import ProductUpdate

    u = ProductUpdate(name="Nuevo")
    dumped = u.model_dump(exclude_unset=True)
    assert dumped == {"name": "Nuevo"}
