"""Repositorio del módulo inventario."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.catalog.models import Category, Product, ProductImage, ProductVariant
from app.modules.catalog.storage import image_url
from app.modules.inventory.models import Inventory, InventoryMovement
from app.modules.pricing.models import PriceList, ProductPrice


def get_by_variant(db: Session, variant_id: int) -> Inventory | None:
    return db.execute(
        select(Inventory).where(Inventory.variant_id == variant_id)
    ).scalar_one_or_none()


def get_by_variant_for_update(db: Session, variant_id: int) -> Inventory | None:
    """Igual que get_by_variant pero con LOCK (FOR UPDATE).

    Obligatorio dentro de operaciones de dominio concurrentes para evitar
    condiciones de carrera en el saldo (§18).
    """
    return db.execute(
        select(Inventory)
        .where(Inventory.variant_id == variant_id)
        .with_for_update()
    ).scalar_one_or_none()


def create_balance(db: Session, variant_id: int, quantity: int) -> Inventory:
    balance = Inventory(variant_id=variant_id, quantity=quantity)
    db.add(balance)
    return balance


def add_movement(
    db: Session,
    *,
    variant_id: int,
    movement_type: str,
    quantity: int,
    balance_after: int,
    reference_type: str | None,
    reference_id: str | None,
    reason: str | None,
    user_id: int | None,
) -> InventoryMovement:
    movement = InventoryMovement(
        variant_id=variant_id,
        movement_type=movement_type,
        quantity=quantity,
        balance_after=balance_after,
        reference_type=reference_type,
        reference_id=reference_id,
        reason=reason,
        user_id=user_id,
    )
    db.add(movement)
    return movement


def list_balances(
    db: Session, *, offset: int, limit: int
) -> tuple[list[Inventory], int]:
    total = db.execute(
        select(func.count()).select_from(Inventory)
    ).scalar_one()
    stmt = (
        select(Inventory)
        .order_by(Inventory.variant_id)
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total


def list_movements(
    db: Session,
    *,
    offset: int,
    limit: int,
    variant_id: int | None,
    movement_type: str | None,
    since: datetime | None = None,
) -> tuple[list[InventoryMovement], int]:
    conditions = []
    if variant_id is not None:
        conditions.append(InventoryMovement.variant_id == variant_id)
    if movement_type is not None:
        conditions.append(InventoryMovement.movement_type == movement_type)
    if since is not None:
        conditions.append(InventoryMovement.created_at >= since)

    total = db.execute(
        select(func.count()).select_from(InventoryMovement).where(*conditions)
    ).scalar_one()
    stmt = (
        select(InventoryMovement)
        .where(*conditions)
        .order_by(InventoryMovement.created_at.desc(), InventoryMovement.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total


def describe_variants(db: Session, variant_ids: list[int]) -> dict[int, dict]:
    """Resuelve los nombres y fotos de una página en dos consultas."""
    if not variant_ids:
        return {}
    retail_list = select(PriceList.id).where(
        PriceList.code == "MINORISTA", PriceList.is_active.is_(True)
    ).scalar_subquery()
    rows = db.execute(
        select(
            ProductVariant.id, ProductVariant.product_id, ProductVariant.size,
            ProductVariant.color, ProductVariant.sku, ProductVariant.barcode,
            ProductVariant.is_active, Product.name.label("product_name"), Product.description,
            Product.is_active.label("product_active"),
            ProductPrice.price, Category.name.label("category_name"),
        ).select_from(ProductVariant).join(
            Product, Product.id == ProductVariant.product_id
        ).outerjoin(Category, Product.category_id == Category.id).outerjoin(ProductPrice, (
            (ProductPrice.variant_id == ProductVariant.id)
            & (ProductPrice.price_list_id == retail_list)
        )).where(ProductVariant.id.in_(variant_ids))
    ).mappings().all()
    images = list(db.scalars(
        select(ProductImage).where(
            ProductImage.product_id.in_({row.product_id for row in rows})
        ).order_by(ProductImage.position, ProductImage.id)
    ))
    details = {}
    for row in rows:
        image = next((item for item in images
                      if item.variant_id == row.id and item.product_id == row.product_id), None)
        if image is None:
            image = next((item for item in images
                          if item.product_id == row.product_id and item.variant_id is None), None)
        details[row.id] = {
            "id": row.id, "product_id": row.product_id, "product_name": row.product_name,
            "description": row.description, "size": row.size, "color": row.color,
            "category_name": row.category_name,
            "sku": row.sku, "barcode": row.barcode,
            "image_url": image_url(image.url) if image else None,
            "is_active": row.is_active and row.product_active,
            "price": str(row.price) if row.price is not None else None,
        }
    return details
