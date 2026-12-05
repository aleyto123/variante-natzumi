"""Schemas (Pydantic v2) del módulo telas."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


# ----------------------------- Telas ----------------------------------
class FabricCreate(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=1, max_length=150)
    fabric_type: str | None = Field(default=None, max_length=80)
    color: str | None = Field(default=None, max_length=50)
    unit: str = Field(default="metro", max_length=20)
    supplier: str | None = Field(default=None, max_length=150)
    is_active: bool = True


class FabricUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    fabric_type: str | None = Field(default=None, max_length=80)
    color: str | None = Field(default=None, max_length=50)
    unit: str | None = Field(default=None, max_length=20)
    supplier: str | None = Field(default=None, max_length=150)
    is_active: bool | None = None


class FabricRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str
    fabric_type: str | None
    color: str | None
    unit: str
    supplier: str | None
    is_active: bool
    created_at: datetime


# ----------------------------- Rollos ---------------------------------
class RollCreate(BaseModel):
    code: str = Field(min_length=1, max_length=60)
    length_meters: Decimal = Field(gt=0)
    # Si no se indica, el rollo empieza lleno (remaining = length).
    remaining_meters: Decimal | None = Field(default=None, ge=0)
    cost_per_meter: Decimal | None = Field(default=None, ge=0)


class RollRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    fabric_id: int
    code: str
    length_meters: Decimal
    remaining_meters: Decimal
    cost_per_meter: Decimal | None
    is_active: bool


# ----------------------------- Consumo --------------------------------
class ConsumptionCreate(BaseModel):
    variant_id: int
    fabric_id: int
    meters_per_unit: Decimal = Field(gt=0)
    note: str | None = None


class ConsumptionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    variant_id: int
    fabric_id: int
    meters_per_unit: Decimal
    note: str | None
