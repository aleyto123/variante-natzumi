"""Schemas (Pydantic v2) del módulo producción."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class MaterialRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    fabric_id: int
    required_meters: Decimal
    estimated_cost: Decimal | None


class OrderCreate(BaseModel):
    variant_id: int
    quantity: int = Field(gt=0)
    code: str | None = Field(default=None, max_length=40)
    notes: str | None = None


class OrderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    variant_id: int
    quantity: int
    status: str
    notes: str | None
    workflow_stage: str | None = None
    created_at: datetime
    started_at: datetime | None
    completed_at: datetime | None


class OrderDetail(OrderRead):
    materials: list[MaterialRead] = []


class OrderCancel(BaseModel):
    reason: str = Field(min_length=3, max_length=500)
