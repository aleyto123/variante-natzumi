"""Schemas (Pydantic v2) del módulo ventas."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


# ----------------------------- Clientes -------------------------------
class CustomerCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    doc_type: str | None = Field(default=None, max_length=20)
    doc_number: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = Field(default=None, max_length=300)


class CustomerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    doc_type: str | None = Field(default=None, max_length=20)
    doc_number: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = Field(default=None, max_length=300)
    is_active: bool | None = None


class CustomerRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    doc_type: str | None
    doc_number: str | None
    email: str | None
    phone: str | None
    address: str | None
    is_active: bool


# ----------------------------- Ítems ----------------------------------
class ItemCreate(BaseModel):
    variant_id: int
    quantity: int = Field(gt=0)
    # Si no se indica, se toma el precio de la lista del pedido.
    unit_price: Decimal | None = Field(default=None, ge=0)


class ItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    variant_id: int
    quantity: int
    name: str | None = None
    size: str | None = None
    color: str | None = None
    unit_price: Decimal


class ItemUpdate(BaseModel):
    quantity: int | None = Field(default=None, gt=0)
    unit_price: Decimal | None = Field(default=None, ge=0)


# ----------------------------- Pedidos --------------------------------
class OrderCreate(BaseModel):
    code: str | None = Field(default=None, max_length=40)
    customer_id: int | None = None
    price_list_id: int | None = None
    notes: str | None = None


class OrderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    customer_id: int | None
    price_list_id: int | None
    status: str
    delivery_name: str | None = None
    delivery_phone: str | None = None
    delivery_address: str | None = None
    total: Decimal
    notes: str | None
    created_at: datetime
    confirmed_at: datetime | None
    completed_at: datetime | None


class OrderDetail(OrderRead):
    items: list[ItemRead] = []


class OrderCancel(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


# ----------------------------- Ventas ---------------------------------
class SaleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    order_id: int
    total: Decimal
    created_by: int | None
    created_at: datetime
