"""Endpoints del módulo ventas (clientes, pedidos y ventas).

Permisos:
- `orders:read` / `orders:write` para clientes y pedidos.
- `sales:read` para consultar ventas.

El flujo de compra es una OPERACIÓN DE DOMINIO (§38):
crear pedido -> agregar ítems -> confirmar (descuenta stock + crea venta).
"""

from __future__ import annotations
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.modules.auth.dependencies import require_permission
from app.modules.auth.schemas import CurrentUser
from app.modules.catalog.models import Product, ProductVariant
from app.modules.sales import repository as repo
from app.modules.sales import schemas, service
from app.modules.sales.models import Customer, OrderItem, Sale
from app.shared.responses import ok, paginated

router = APIRouter(tags=["sales"])


# ======================================================================
# CLIENTES
# ======================================================================
@router.get("/customers")
def list_customers(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: str | None = Query(None),
    db: Session = Depends(get_db),
    _=Depends(require_permission("orders:read")),
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_customers(db, offset=offset, limit=page_size, search=search)
    data = [schemas.CustomerRead.model_validate(c).model_dump() for c in items]
    return paginated(data, page=page, page_size=page_size, total_items=total)


@router.get("/customers/{customer_id}")
def get_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("orders:read")),
) -> dict:
    customer = service.get_customer(db, customer_id)
    return ok(customer.model_dump())


@router.post("/customers", status_code=201)
def create_customer(
    payload: schemas.CustomerCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("orders:write")),
) -> dict:
    customer = service.create_customer(db, payload)
    return ok(customer.model_dump())


@router.patch("/customers/{customer_id}")
def update_customer(
    customer_id: int,
    payload: schemas.CustomerUpdate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("orders:write")),
) -> dict:
    customer = service.update_customer(db, customer_id, payload)
    return ok(customer.model_dump())


# ======================================================================
# PEDIDOS
# ======================================================================
@router.get("/orders")
def list_orders(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: str | None = Query(None),
    customer_id: int | None = Query(None),
    db: Session = Depends(get_db),
    _=Depends(require_permission("orders:read")),
    dashboard: bool = False,
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_orders(
        db,
        offset=offset,
        limit=page_size,
        status=status,
        customer_id=customer_id,
    )
    data = [schemas.OrderRead.model_validate(o).model_dump() for o in items]
    if dashboard and items:
        order_ids = [order.id for order in items]
        customer_ids = {order.customer_id for order in items if order.customer_id is not None}
        customers = dict(db.execute(
            select(Customer.id, Customer.name).where(Customer.id.in_(customer_ids))
        ).all())
        product_names: dict[int, set[str]] = {}
        for order_id, name in db.execute(
            select(OrderItem.order_id, Product.name)
            .join(ProductVariant, ProductVariant.id == OrderItem.variant_id)
            .join(Product, Product.id == ProductVariant.product_id)
            .where(OrderItem.order_id.in_(order_ids))
        ):
            product_names.setdefault(order_id, set()).add(name)
        sale_dates = dict(db.execute(
            select(Sale.order_id, Sale.created_at).where(Sale.order_id.in_(order_ids))
        ).all())
        for row, order in zip(data, items):
            row.update(
                customer_name=customers.get(order.customer_id) or order.delivery_name,
                product_names=sorted(product_names.get(order.id, set())),
                sale_at=sale_dates.get(order.id),
            )

    return paginated(data, page=page, page_size=page_size, total_items=total)


@router.get("/orders/{order_id}")
def get_order(
    order_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("orders:read")),
) -> dict:
    detail = service.get_order(db, order_id)
    return ok(detail.model_dump(mode="json"))


@router.post("/orders", status_code=201)
def create_order(
    payload: schemas.OrderCreate,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("orders:write")),
) -> dict:
    detail = service.create_order(db, payload, user_id=user.id)
    return ok(detail.model_dump(mode="json"))


@router.post("/orders/{order_id}/items", status_code=201)
def add_item(
    order_id: int,
    payload: schemas.ItemCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("orders:write")),
) -> dict:
    detail = service.add_item(db, order_id, payload)
    return ok(detail.model_dump(mode="json"))


@router.patch("/orders/{order_id}/items/{item_id}")
def update_item(
    order_id: int,
    item_id: int,
    payload: schemas.ItemUpdate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("orders:write")),
) -> dict:
    detail = service.update_item(db, order_id, item_id, payload)
    return ok(detail.model_dump(mode="json"))


@router.delete("/orders/{order_id}/items/{item_id}")
def remove_item(
    order_id: int,
    item_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("orders:write")),
) -> dict:
    detail = service.remove_item(db, order_id, item_id)
    return ok(detail.model_dump(mode="json"))


class ConfirmOrderPayment(BaseModel):
    payment_method: Literal["Yape", "Efectivo", "Tarjeta"] | None = None


@router.post("/orders/{order_id}/confirm")
def confirm_order(
    order_id: int,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("orders:write")),
    payment: ConfirmOrderPayment | None = None,
) -> dict:
    detail = service.confirm_order(
        db, order_id, user_id=user.id, payment_method=payment.payment_method if payment else None
    )
    return ok(detail.model_dump(mode="json"))


@router.post("/orders/{order_id}/complete")
def complete_order(
    order_id: int,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("orders:write")),
) -> dict:
    detail = service.complete_order(db, order_id, user_id=user.id)
    return ok(detail.model_dump(mode="json"))


@router.post("/orders/{order_id}/cancel")
def cancel_order(
    order_id: int,
    payload: schemas.OrderCancel,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("orders:write")),
) -> dict:
    detail = service.cancel_order(db, order_id, reason=payload.reason, user_id=user.id)
    return ok(detail.model_dump(mode="json"))


# ======================================================================
# VENTAS
# ======================================================================
@router.get("/sales")
def list_sales(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _=Depends(require_permission("sales:read")),
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_sales(db, offset=offset, limit=page_size)
    data = [schemas.SaleRead.model_validate(s).model_dump() for s in items]
    return paginated(data, page=page, page_size=page_size, total_items=total)


@router.get("/sales/{sale_id}")
def get_sale(
    sale_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("sales:read")),
) -> dict:
    sale = service.get_sale(db, sale_id)
    return ok(sale.model_dump(mode="json"))
