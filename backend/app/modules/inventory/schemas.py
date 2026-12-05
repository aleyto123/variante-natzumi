"""Schemas (Pydantic v2) del módulo inventario."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class InventoryVariantRead(BaseModel):
    id: int
    product_id: int
    product_name: str
    description: str | None
    size: str
    color: str
    sku: str
    barcode: str
    image_url: str | None
    is_active: bool
    price: str | None


class InventoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    variant_id: int
    quantity: int
    updated_at: datetime
    variant: InventoryVariantRead | None = None


class MovementRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    variant_id: int
    movement_type: str
    quantity: int
    balance_after: int
    reference_type: str | None
    reference_id: str | None
    reason: str | None
    user_id: int | None
    created_at: datetime
    variant: InventoryVariantRead | None = None


class AdjustmentCreate(BaseModel):
    """Ajuste manual auditado.

    El cliente indica el NUEVO saldo deseado y un motivo obligatorio.
    El backend calcula el delta y registra el movimiento ADJUSTMENT.
    """

    variant_id: int
    new_quantity: int = Field(ge=0)
    reason: str = Field(min_length=3, max_length=500)
