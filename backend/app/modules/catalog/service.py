"""Servicio del catálogo: reglas de negocio y unidad de trabajo.

Errores de dominio (ver docs/03-api.md):
- 409 SKU_ALREADY_EXISTS
- 409 VARIANT_COMBO_EXISTS
- 404 CATEGORY_NOT_FOUND / PRODUCT_NOT_FOUND / VARIANT_NOT_FOUND
"""

from __future__ import annotations

import logging
from typing import BinaryIO
from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.modules.auth.models import AuditEvent
from app.modules.catalog import repository as repo
from app.modules.catalog import schemas, storage
from app.modules.catalog.models import (
    VARIANT_BARCODE_PREFIX,
    Category,
    Product,
    ProductImage,
    ProductVariant,
)
from app.modules.inventory.models import Inventory
from app.modules.production.models import ProductionOrder
from app.modules.sales.models import OrderItem

logger = logging.getLogger(__name__)


# ----------------------------- Categorías -----------------------------
def create_category(db: Session, data: schemas.CategoryCreate) -> Category:
    if repo.get_category_by_name(db, data.name) is not None:
        raise ConflictError("Ya existe una categoría con ese nombre.")
    if repo.get_category_by_slug(db, data.slug) is not None:
        raise ConflictError("Ya existe una categoría con ese slug.")
    if data.parent_id is not None and repo.get_category(db, data.parent_id) is None:
        raise NotFoundError("La categoría padre no existe.")

    category = Category(
        name=data.name,
        slug=data.slug,
        parent_id=data.parent_id,
        is_active=data.is_active,
    )
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


def update_category(
    db: Session, category_id: int, data: schemas.CategoryUpdate
) -> Category:
    category = repo.get_category(db, category_id)
    if category is None:
        raise NotFoundError("La categoría no existe.")

    if data.name is not None and data.name.lower() != category.name.lower():
        existing = repo.get_category_by_name(db, data.name)
        if existing is not None and existing.id != category_id:
            raise ConflictError("Ya existe una categoría con ese nombre.")

    if data.slug is not None and data.slug != category.slug:
        existing_slug = repo.get_category_by_slug(db, data.slug)
        if existing_slug is not None and existing_slug.id != category_id:
            raise ConflictError("Ya existe una categoría con ese slug.")

    if data.parent_id is not None:
        if data.parent_id == category_id:
            raise ConflictError("Una categoría no puede ser su propia padre.")
        if repo.get_category(db, data.parent_id) is None:
            raise NotFoundError("La categoría padre no existe.")

    payload = data.model_dump(exclude_unset=True)
    for field, value in payload.items():
        setattr(category, field, value)
    db.commit()
    db.refresh(category)
    return category


# ----------------------------- Productos ------------------------------
def create_product(db: Session, data: schemas.ProductCreate) -> Product:
    if repo.get_product_by_sku(db, data.sku) is not None:
        raise ConflictError("El SKU ya está registrado.")
    if data.category_id is not None and repo.get_category(db, data.category_id) is None:
        raise NotFoundError("La categoría no existe.")

    product = Product(
        sku=data.sku,
        name=data.name,
        description=data.description,
        category_id=data.category_id,
        is_active=data.is_active,
    )
    if data.initial_variant is not None:
        product.variants.append(_new_variant(db, data.initial_variant))
    db.add(product)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("El SKU del producto o de su variante ya está registrado.") from exc
    db.refresh(product)
    return product


def update_product(db: Session, product_id: int, data: schemas.ProductUpdate) -> Product:
    product = repo.get_product(db, product_id)
    if product is None:
        raise NotFoundError("El producto no existe.")

    if data.sku is not None and data.sku != product.sku:
        existing = repo.get_product_by_sku(db, data.sku)
        if existing is not None and existing.id != product_id:
            raise ConflictError("El SKU ya está registrado.")

    if data.category_id is not None and repo.get_category(db, data.category_id) is None:
        raise NotFoundError("La categoría no existe.")

    payload = data.model_dump(exclude_unset=True)
    for field, value in payload.items():
        setattr(product, field, value)
    db.commit()
    db.refresh(product)
    return product


def remove_product(db: Session, product_id: int, actor_id: int) -> dict:
    product = db.scalar(select(Product).where(Product.id == product_id).with_for_update())
    if product is None:
        raise NotFoundError("El producto no existe.")
    variants = list(db.scalars(select(ProductVariant).where(
        ProductVariant.product_id == product_id
    ).with_for_update()))
    ids = [variant.id for variant in variants]
    if ids:
        has_orders = db.scalar(select(OrderItem.id).where(OrderItem.variant_id.in_(ids)).limit(1))
        has_production = db.scalar(select(ProductionOrder.id).where(
            ProductionOrder.variant_id.in_(ids)
        ).limit(1))
        if has_orders is not None or has_production is not None:
            raise ConflictError(
                "Este producto tiene pedidos, ventas o confecciones registrados. "
                "Puedes desactivarlo para retirarlo de la tienda y conservar su historial."
            )
    references = {image.url for image in repo.list_images(db, product_id)}
    units = db.scalar(select(func.coalesce(func.sum(Inventory.quantity), 0)).where(
        Inventory.variant_id.in_(ids)
    )) if ids else 0
    result = {"deleted": True, "id": product.id, "name": product.name}
    db.add(AuditEvent(
        actor_id=actor_id, action="product.delete", target=f"products/{product.id}",
        detail=(f"Producto eliminado: {product.name}. SKU: {product.sku}. "
                f"Variantes: {len(ids)}. Unidades retiradas: {units}.")[:500],
    ))
    db.delete(product)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            "El producto tiene registros relacionados y no se puede eliminar. "
            "Desactívalo para conservar su historial."
        ) from exc
    # Los archivos se retiran únicamente después de confirmar la eliminación en PostgreSQL.
    # Una referencia compartida por otro producto debe conservarse.
    for reference in references:
        try:
            shared = db.scalar(select(ProductImage.id).where(
                ProductImage.url == reference
            ).limit(1))
            if shared is None:
                storage.delete_image(reference)
        except Exception:
            logger.warning("No se pudo limpiar la fotografía del producto eliminado %s", product_id)
    return result


# ----------------------------- Variantes ------------------------------
def _new_variant(db: Session, data: schemas.VariantCreate) -> ProductVariant:
    sku = data.sku or f"V-{uuid4().hex.upper()}"
    if sku.strip().startswith(VARIANT_BARCODE_PREFIX):
        raise ConflictError("El prefijo NMV: está reservado para etiquetas de prendas.")
    if repo.get_variant_by_sku(db, sku) is not None:
        raise ConflictError("El SKU de la variante ya está registrado.")
    return ProductVariant(sku=sku, size=data.size, color=data.color, is_active=data.is_active)


def create_variant(
    db: Session, product_id: int, data: schemas.VariantCreate
) -> ProductVariant:
    product = repo.get_product(db, product_id)
    if product is None:
        raise NotFoundError("El producto no existe.")

    combo = repo.find_variant_by_combo(db, product_id, data.size, data.color)
    if combo is not None:
        raise ConflictError(
            "Ya existe una variante con esa talla y color para el producto."
        )

    variant = _new_variant(db, data)
    variant.product_id = product_id
    db.add(variant)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("El SKU o la combinación de talla y color ya existe.") from exc
    db.refresh(variant)
    return variant


def update_variant(
    db: Session, variant_id: int, data: schemas.VariantUpdate
) -> ProductVariant:
    variant = repo.get_variant(db, variant_id)
    if variant is None:
        raise NotFoundError("La variante no existe.")

    if data.sku is not None and data.sku != variant.sku:
        if data.sku.strip().startswith(VARIANT_BARCODE_PREFIX):
            raise ConflictError("El prefijo NMV: está reservado para etiquetas de prendas.")
        existing = repo.get_variant_by_sku(db, data.sku)
        if existing is not None and existing.id != variant_id:
            raise ConflictError("El SKU de la variante ya está registrado.")

    new_size = data.size if data.size is not None else variant.size
    new_color = data.color if data.color is not None else variant.color
    if new_size != variant.size or new_color != variant.color:
        combo = repo.find_variant_by_combo(db, variant.product_id, new_size, new_color)
        if combo is not None and combo.id != variant_id:
            raise ConflictError(
                "Ya existe una variante con esa talla y color para el producto."
            )
        variant.label_printed_at = None

    payload = data.model_dump(exclude_unset=True)
    for field, value in payload.items():
        setattr(variant, field, value)
    db.commit()
    db.refresh(variant)
    return variant


def add_image(
    db: Session, product_id: int, data: schemas.ImageCreate
) -> ProductImage:
    product = repo.get_product(db, product_id)
    if product is None:
        raise NotFoundError("El producto no existe.")

    if data.variant_id is not None:
        variant = repo.get_variant(db, data.variant_id)
        if variant is None or variant.product_id != product_id:
            raise NotFoundError("La variante no pertenece al producto.")

    image = ProductImage(
        product_id=product_id,
        variant_id=data.variant_id,
        url=data.url,
        position=data.position,
    )
    db.add(image)
    db.commit()
    db.refresh(image)
    return image


def upload_image(
    db: Session, product_id: int, file: BinaryIO, variant_id: int | None = None
) -> ProductImage:
    product = db.scalar(select(Product).where(Product.id == product_id).with_for_update())
    if product is None:
        raise NotFoundError("El producto no existe.")
    if variant_id is not None:
        variant = repo.get_variant(db, variant_id)
        if variant is None or variant.product_id != product_id:
            raise NotFoundError("La variante no pertenece al producto.")
    reference = storage.save_image(file.read(storage.MAX_IMAGE_BYTES + 1))
    try:
        position = db.scalar(select(func.max(ProductImage.position)).where(
            ProductImage.product_id == product_id
        ))
        image = ProductImage(
            product_id=product_id, variant_id=variant_id, url=reference,
            position=(position + 1) if position is not None else 0,
        )
        db.add(image)
        db.commit()
        db.refresh(image)
        return image
    except Exception:
        db.rollback()
        storage.delete_image(reference)
        raise


def remove_image(db: Session, product_id: int, image_id: int) -> None:
    image = db.scalar(select(ProductImage).where(
        ProductImage.id == image_id, ProductImage.product_id == product_id
    ).with_for_update())
    if image is None:
        raise NotFoundError("La imagen no existe.")
    reference = image.url
    db.delete(image)
    db.commit()
    storage.delete_image(reference)
