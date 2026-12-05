"""Schemas (Pydantic v2) del módulo precios."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


# ----------------------------- Listas ---------------------------------
class PriceListCreate(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=1, max_length=120)
    currency: str = Field(default="PEN", min_length=3, max_length=3)
    is_active: bool = True


class PriceListRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str
    currency: str
    is_active: bool


# ----------------------------- Precios --------------------------------
class PriceUpsert(BaseModel):
    price: Decimal = Field(gt=0)
    cost: Decimal | None = Field(default=None, ge=0)


class PriceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    variant_id: int
    price_list_id: int
    price: Decimal
    cost: Decimal | None
    updated_at: datetime


class PriceWithMargin(BaseModel):
    """Precio enriquecido con margen calculado (no almacenado)."""

    model_config = ConfigDict(from_attributes=True)
    id: int
    variant_id: int
    price_list_id: int
    price: Decimal
    cost: Decimal | None
    margin_percent: Decimal | None = None


class HistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    variant_id: int
    price_list_id: int
    old_price: Decimal | None
    new_price: Decimal
    old_cost: Decimal | None
    new_cost: Decimal | None
    user_id: int | None
    created_at: datetime
