"""Tienda: precios desde PostgreSQL, pedidos propios y perfil de compra."""

import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError
from app.db.session import get_db
from app.modules.auth.accounts import audit
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.schemas import CurrentUser
from app.modules.catalog.models import Product, ProductVariant
from app.modules.catalog.storage import image_url
from app.modules.inventory.models import Inventory
from app.modules.pricing.models import PriceList, ProductPrice
from app.modules.sales.models import Customer, Order, OrderItem
from app.modules.sales.schemas import ItemRead, OrderRead
from app.shared.responses import ok

router = APIRouter(tags=["shop"])


def retail_list(db: Session) -> PriceList:
    price_list = db.scalar(
        select(PriceList).where(PriceList.code == "MINORISTA", PriceList.is_active.is_(True))
    )
    if price_list is None:
        raise ConflictError("La lista MINORISTA todavía no está publicada.")
    return price_list


@router.get("/shop/catalog")
def catalog(db: Session = Depends(get_db)) -> dict:
    price_list = db.scalar(
        select(PriceList).where(PriceList.code == "MINORISTA", PriceList.is_active.is_(True))
    )
    if price_list is None:
        return ok([])
    result = []
    for product in db.scalars(
        select(Product).where(Product.is_active.is_(True)).order_by(Product.id)
    ):
        variants = []
        for variant in product.variants:
            price = db.scalar(
                select(ProductPrice).where(
                    ProductPrice.variant_id == variant.id,
                    ProductPrice.price_list_id == price_list.id,
                )
            )
            if not variant.is_active or price is None:
                continue
            stock = (
                db.scalar(select(Inventory.quantity).where(Inventory.variant_id == variant.id)) or 0
            )
            variants.append(
                {
                    "id": variant.id,
                    "size": variant.size,
                    "color": variant.color,
                    "sku": variant.sku,
                    "price": str(price.price),
                    "stock": stock,
                }
            )
        if variants:
            result.append(
                {
                    "id": product.sku.lower(),
                    "product_id": product.id,
                    "description": product.description,
                    "image_url": next(
                        (
                            image_url(image.url)
                            for image in sorted(product.images, key=lambda image: image.position)
                        ),
                        None,
                    ),
                    "name": product.name,
                    "category": product.category.name if product.category else "Prendas",
                    "collection": "boys"
                    if product.category and product.category.slug.startswith("boys-")
                    else "girls",
                    "price": variants[0]["price"],
                    "variants": variants,
                }
            )
    return ok(result)


class CheckoutItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_code: str = Field(max_length=64)
    size: str = Field(max_length=30)
    color: str = Field(max_length=40)
    quantity: int = Field(ge=1, le=99)


class Checkout(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: uuid.UUID
    items: list[CheckoutItem] = Field(min_length=1, max_length=100)


@router.post("/shop/checkout", status_code=201)
def checkout(
    data: Checkout, db: Session = Depends(get_db), user: CurrentUser = Depends(get_current_user)
) -> dict:
    customer = db.scalar(select(Customer).where(Customer.user_id == user.id))
    if customer is None or not customer.phone or not customer.address:
        raise ConflictError(
            "Completa celular y dirección en Mi cuenta antes de registrar el pedido."
        )
    # Serialize retries per customer; the deterministic code is unique in PostgreSQL.
    db.scalar(select(Customer).where(Customer.id == customer.id).with_for_update())
    code = f"WEB-{data.request_id.hex}"
    existing = db.scalar(select(Order).where(Order.code == code))
    if existing:
        if existing.customer_id != customer.id:
            raise ConflictError("Identificador de pedido no disponible.")
        return ok(
            {
                "id": existing.id,
                "code": existing.code,
                "total": str(existing.total),
                "status": existing.status,
            }
        )
    price_list = retail_list(db)
    order = Order(
        code=code,
        customer_id=customer.id,
        price_list_id=price_list.id,
        created_by=user.id,
        status="DRAFT",
        notes="Pedido web pendiente de confirmar disponibilidad y pago.",
        delivery_name=customer.name,
        delivery_phone=customer.phone,
        delivery_address=customer.address,
        total=Decimal("0"),
    )
    db.add(order)
    db.flush()
    grouped = {}
    for item in data.items:
        variant = db.scalar(
            select(ProductVariant)
            .join(Product)
            .where(
                func.lower(Product.sku) == item.product_code.lower(),
                Product.is_active.is_(True),
                ProductVariant.size == item.size,
                func.lower(ProductVariant.color) == item.color.lower(),
                ProductVariant.is_active.is_(True),
            )
        )
        if variant is None:
            raise ConflictError("Una prenda seleccionada no está publicada. Actualiza el catálogo.")
        grouped[variant.id] = grouped.get(variant.id, 0) + item.quantity
    for variant_id, quantity in grouped.items():
        if quantity > 99:
            raise ConflictError("El máximo por variante es 99 unidades.")
        price = db.scalar(
            select(ProductPrice).where(
                ProductPrice.variant_id == variant_id, ProductPrice.price_list_id == price_list.id
            )
        )
        if price is None:
            raise ConflictError("Una variante no tiene precio publicado.")
        db.add(
            OrderItem(
                order_id=order.id, variant_id=variant_id, quantity=quantity, unit_price=price.price
            )
        )
        order.total += price.price * quantity
    audit(db, user.id, "shop.order", order.code)
    db.commit()
    return ok(
        {"id": order.id, "code": order.code, "total": str(order.total), "status": order.status}
    )


@router.get("/account/orders")
def my_orders(db: Session = Depends(get_db), user: CurrentUser = Depends(get_current_user)) -> dict:
    customer = db.scalar(select(Customer).where(Customer.user_id == user.id))
    if customer is None:
        return ok([])
    orders = db.scalars(
        select(Order).where(Order.customer_id == customer.id).order_by(Order.id.desc()).limit(100)
    )
    result = []
    for order in orders:
        value = OrderRead.model_validate(order).model_dump()
        value["items"] = [
            {
                **ItemRead.model_validate(item).model_dump(),
                "name": db.get(ProductVariant, item.variant_id).product.name,
                "size": db.get(ProductVariant, item.variant_id).size,
                "color": db.get(ProductVariant, item.variant_id).color,
            }
            for item in order.items
        ]
        result.append(value)
    return ok(result)
