"""Schemas (Pydantic v2) del módulo catálogo."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_serializer

from app.modules.catalog.storage import image_url


# ----------------------------- Categorías -----------------------------
class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    slug: str = Field(min_length=1, max_length=140)
    parent_id: int | None = None
    is_active: bool = True


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    slug: str | None = Field(default=None, min_length=1, max_length=140)
    parent_id: int | None = None
    is_active: bool | None = None


class CategoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    slug: str
    parent_id: int | None
    is_active: bool


# ----------------------------- Variantes ------------------------------
class VariantCreate(BaseModel):
    sku: str | None = Field(default=None, min_length=1, max_length=64)
    size: str = Field(min_length=1, max_length=30)
    color: str = Field(min_length=1, max_length=40)
    is_active: bool = True


class VariantUpdate(BaseModel):
    sku: str | None = Field(default=None, min_length=1, max_length=64)
    size: str | None = Field(default=None, min_length=1, max_length=30)
    color: str | None = Field(default=None, min_length=1, max_length=40)
    is_active: bool | None = None


class VariantRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    product_id: int
    sku: str
    barcode: str
    size: str
    color: str
    is_active: bool


# ----------------------------- Imágenes -------------------------------
class ImageRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    url: str
    variant_id: int | None
    position: int

    @field_serializer("url")
    def public_url(self, value: str) -> str:
        return image_url(value)


class ImageCreate(BaseModel):
    url: str = Field(min_length=1, max_length=500)
    variant_id: int | None = None
    position: int = 0


# ----------------------------- Productos ------------------------------
class ProductCreate(BaseModel):
    sku: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    category_id: int | None = None
    is_active: bool = True
    initial_variant: VariantCreate | None = None


class ProductUpdate(BaseModel):
    sku: str | None = Field(default=None, min_length=1, max_length=64)
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    category_id: int | None = None
    is_active: bool | None = None


class ProductRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    sku: str
    name: str
    description: str | None
    category_id: int | None
    is_active: bool
    created_at: datetime


class ProductDetail(ProductRead):
    variants: list[VariantRead] = []
    images: list[ImageRead] = []
