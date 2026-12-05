"""Repositorio del módulo catálogo: consultas sobre la sesión activa."""

from __future__ import annotations

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.modules.catalog.models import (
    Category,
    Product,
    ProductImage,
    ProductVariant,
)


# ----------------------------- Categorías -----------------------------
def get_category(db: Session, category_id: int) -> Category | None:
    return db.get(Category, category_id)


def get_category_by_name(db: Session, name: str) -> Category | None:
    return db.execute(
        select(Category).where(func.lower(Category.name) == name.lower())
    ).scalar_one_or_none()


def get_category_by_slug(db: Session, slug: str) -> Category | None:
    return db.execute(
        select(Category).where(Category.slug == slug)
    ).scalar_one_or_none()


def list_categories(
    db: Session, *, offset: int, limit: int, only_active: bool
) -> tuple[list[Category], int]:
    conditions = []
    if only_active:
        conditions.append(Category.is_active.is_(True))
    count_stmt = select(func.count()).select_from(Category).where(*conditions)
    total = db.execute(count_stmt).scalar_one()
    stmt = (
        select(Category)
        .where(*conditions)
        .order_by(Category.name)
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total


# ----------------------------- Productos ------------------------------
def get_product(db: Session, product_id: int) -> Product | None:
    return db.get(Product, product_id)


def get_product_by_sku(db: Session, sku: str) -> Product | None:
    return db.execute(
        select(Product).where(Product.sku == sku)
    ).scalar_one_or_none()


def list_products(
    db: Session,
    *,
    offset: int,
    limit: int,
    search: str | None,
    category_id: int | None,
    only_active: bool,
) -> tuple[list[Product], int]:
    conditions = []
    if search:
        like = f"%{search}%"
        conditions.append(or_(Product.name.ilike(like), Product.sku.ilike(like)))
    if category_id is not None:
        conditions.append(Product.category_id == category_id)
    if only_active:
        conditions.append(Product.is_active.is_(True))

    total = db.execute(
        select(func.count()).select_from(Product).where(*conditions)
    ).scalar_one()
    stmt = (
        select(Product)
        .where(*conditions)
        .order_by(Product.name)
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total


# ----------------------------- Variantes ------------------------------
def get_variant(db: Session, variant_id: int) -> ProductVariant | None:
    return db.get(ProductVariant, variant_id)


def get_variant_by_sku(db: Session, sku: str) -> ProductVariant | None:
    return db.execute(
        select(ProductVariant).where(ProductVariant.sku == sku)
    ).scalar_one_or_none()


def find_variant_by_combo(
    db: Session, product_id: int, size: str, color: str
) -> ProductVariant | None:
    return db.execute(
        select(ProductVariant).where(
            ProductVariant.product_id == product_id,
            ProductVariant.size == size,
            ProductVariant.color == color,
        )
    ).scalar_one_or_none()


def list_variants(db: Session, product_id: int) -> list[ProductVariant]:
    return list(
        db.execute(
            select(ProductVariant)
            .where(ProductVariant.product_id == product_id)
            .order_by(ProductVariant.size, ProductVariant.color)
        )
        .scalars()
        .all()
    )


# ----------------------------- Imágenes -------------------------------
def list_images(db: Session, product_id: int) -> list[ProductImage]:
    return list(
        db.execute(
            select(ProductImage)
            .where(ProductImage.product_id == product_id)
            .order_by(ProductImage.position)
        )
        .scalars()
        .all()
    )
