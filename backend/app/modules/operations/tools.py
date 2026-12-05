import re

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.errors import ConflictError, NotFoundError, PermissionDeniedError
from app.db.session import get_db
from app.modules.auth.accounts import audit
from app.modules.auth.dependencies import require_permission
from app.modules.auth.schemas import CurrentUser
from app.modules.catalog.models import VARIANT_BARCODE_PREFIX, Product, ProductVariant
from app.modules.catalog.storage import image_url
from app.modules.inventory.models import Inventory
from app.modules.operations.router import record
from app.modules.pricing.models import PriceList, ProductPrice
from app.modules.production.models import ProductionOrder
from app.modules.sales.models import Order
from app.shared.responses import ok

router = APIRouter(tags=["tools"])


def _retail_price_list_id(db: Session) -> int | None:
    return db.scalar(
        select(PriceList.id).where(PriceList.code == "MINORISTA", PriceList.is_active.is_(True))
    )


def _variant_details(db: Session, variant: ProductVariant, price_list_id: int | None) -> dict:
    stock = db.scalar(select(Inventory.quantity).where(Inventory.variant_id == variant.id)) or 0
    price = None
    if price_list_id is not None:
        price = db.scalar(
            select(ProductPrice.price).where(
                ProductPrice.variant_id == variant.id,
                ProductPrice.price_list_id == price_list_id,
            )
        )
    product = variant.product
    photo = min(
        (image for image in product.images if image.variant_id in (None, variant.id)),
        key=lambda image: (image.variant_id is None, image.position, image.id),
        default=None,
    )
    return {
        **record(variant),
        "barcode": variant.barcode,
        "name": product.name,
        "category": product.category.name if product.category else None,
        "image_url": image_url(photo.url) if photo else None,
        "stock": stock,
        "price": price,
    }


@router.get("/operations/variants")
def variants(
    db: Session = Depends(get_db), _=Depends(require_permission("inventory:read"))
) -> dict:
    rows = db.scalars(
        select(ProductVariant)
        .join(Product)
        .options(
            joinedload(ProductVariant.product).joinedload(Product.category),
            joinedload(ProductVariant.product).selectinload(Product.images),
        )
        .where(ProductVariant.is_active.is_(True), Product.is_active.is_(True))
        .order_by(ProductVariant.id)
        .limit(1000)
    )
    price_list_id = _retail_price_list_id(db)
    return ok([_variant_details(db, variant, price_list_id) for variant in rows])


@router.get("/operations/scan")
def scan(
    code: str = Query(min_length=1, max_length=100),
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("inventory:read")),
) -> dict:
    code = code.strip()
    barcode_id = re.fullmatch(rf"{VARIANT_BARCODE_PREFIX}([1-9][0-9]{{0,9}})", code)
    if barcode_id:
        condition = ProductVariant.id == int(barcode_id[1])
    else:
        batch = db.scalar(select(ProductionOrder).where(ProductionOrder.code == code))
        if batch:
            if "production:read" not in user.permissions:
                raise PermissionDeniedError("Se requiere acceso a producción para consultar lotes.")
            return ok({"type": "production", **record(batch)})
        condition = ProductVariant.sku == code
    variant = db.scalar(
        select(ProductVariant)
        .join(Product)
        .where(condition, ProductVariant.is_active.is_(True), Product.is_active.is_(True))
    )
    if variant is None:
        raise NotFoundError("No encontramos ese código de lote o variante.")
    return ok({"type": "variant", **_variant_details(db, variant, _retail_price_list_id(db))})


class SaleLine(BaseModel):
    variant_id: int
    quantity: int = Field(ge=1, le=99)


class SaleDraft(BaseModel):
    customer_id: int | None = None
    items: list[SaleLine] = Field(min_length=1, max_length=100)


@router.post("/operations/sale-draft", status_code=201)
def sale_draft(
    data: SaleDraft,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("sales:write")),
) -> dict:
    import uuid
    from decimal import Decimal

    from app.modules.sales.models import Customer, OrderItem
    from app.modules.sales.shop import retail_list

    if data.customer_id and db.get(Customer, data.customer_id) is None:
        raise NotFoundError("El cliente no existe.")
    price_list = retail_list(db)
    order = Order(
        code=f"POS-{uuid.uuid4().hex[:12].upper()}",
        customer_id=data.customer_id,
        price_list_id=price_list.id,
        created_by=user.id,
        status="DRAFT",
        total=Decimal("0"),
    )
    db.add(order)
    db.flush()
    grouped = {}
    for item in data.items:
        grouped[item.variant_id] = grouped.get(item.variant_id, 0) + item.quantity
    for variant_id, quantity in grouped.items():
        variant = db.get(ProductVariant, variant_id)
        if variant is None or not variant.is_active or not variant.product.is_active:
            raise ConflictError("La variante no está disponible.")
        price = db.scalar(
            select(ProductPrice.price).where(
                ProductPrice.variant_id == variant_id, ProductPrice.price_list_id == price_list.id
            )
        )
        stock = db.scalar(select(Inventory.quantity).where(Inventory.variant_id == variant_id)) or 0
        if price is None or quantity > stock or quantity > 99:
            raise ConflictError("Revisa el precio y la cantidad disponible de cada variante.")
        db.add(
            OrderItem(order_id=order.id, variant_id=variant_id, quantity=quantity, unit_price=price)
        )
        order.total += price * quantity
    audit(db, user.id, "sale.draft", order.code)
    db.commit()
    return ok(record(order))
