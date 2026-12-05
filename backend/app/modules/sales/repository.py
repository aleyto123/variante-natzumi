"""Repositorio del módulo ventas."""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.modules.sales.models import Customer, Order, OrderItem, Sale


# ----------------------------- Clientes -------------------------------
def get_customer(db: Session, customer_id: int) -> Customer | None:
    return db.get(Customer, customer_id)


def add_customer(
    db: Session,
    *,
    name: str,
    doc_type: str | None,
    doc_number: str | None,
    email: str | None,
    phone: str | None,
    address: str | None,
) -> Customer:
    customer = Customer(
        name=name,
        doc_type=doc_type,
        doc_number=doc_number,
        email=email,
        phone=phone,
        address=address,
    )
    db.add(customer)
    db.flush()
    return customer


def list_customers(
    db: Session, *, offset: int, limit: int, search: str | None
) -> tuple[list[Customer], int]:
    conditions = []
    if search:
        like = f"%{search}%"
        conditions.append(
            or_(
                Customer.name.ilike(like),
                Customer.doc_number.ilike(like),
            )
        )
    total = db.execute(
        select(func.count()).select_from(Customer).where(*conditions)
    ).scalar_one()
    stmt = (
        select(Customer)
        .where(*conditions)
        .order_by(Customer.name)
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total


# ----------------------------- Pedidos --------------------------------
def add_order(
    db: Session,
    *,
    code: str,
    customer_id: int | None,
    price_list_id: int | None,
    notes: str | None,
    created_by: int | None,
) -> Order:
    order = Order(
        code=code,
        customer_id=customer_id,
        price_list_id=price_list_id,
        notes=notes,
        created_by=created_by,
    )
    db.add(order)
    db.flush()
    return order


def recalculate_total(db: Session, order: Order) -> Decimal:
    """Recalcula el total del pedido a partir de sus ítems (snapshot)."""
    # La relación order.items puede haber sido cargada antes de agregar o borrar
    # una línea. Calculamos desde las filas actuales, dentro de la transacción.
    db.flush()
    total = Decimal(db.scalar(select(func.coalesce(
        func.sum(OrderItem.unit_price * OrderItem.quantity), 0
    )).where(OrderItem.order_id == order.id)))
    order.total = total
    return total


def get_order(db: Session, order_id: int) -> Order | None:
    return db.get(Order, order_id)


def get_order_by_code(db: Session, code: str) -> Order | None:
    return db.execute(
        select(Order).where(Order.code == code)
    ).scalar_one_or_none()


def list_orders(
    db: Session,
    *,
    offset: int,
    limit: int,
    status: str | None,
    customer_id: int | None,
) -> tuple[list[Order], int]:
    conditions = []
    if status is not None:
        conditions.append(Order.status == status)
    if customer_id is not None:
        conditions.append(Order.customer_id == customer_id)

    total = db.execute(
        select(func.count()).select_from(Order).where(*conditions)
    ).scalar_one()
    stmt = (
        select(Order)
        .where(*conditions)
        .order_by(Order.created_at.desc(), Order.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total


def get_item(db: Session, item_id: int) -> OrderItem | None:
    return db.get(OrderItem, item_id)


def find_item(db: Session, order_id: int, variant_id: int) -> OrderItem | None:
    return db.execute(
        select(OrderItem).where(
            OrderItem.order_id == order_id,
            OrderItem.variant_id == variant_id,
        )
    ).scalar_one_or_none()


def add_item(
    db: Session,
    *,
    order_id: int,
    variant_id: int,
    quantity: int,
    unit_price,
) -> OrderItem:
    item = OrderItem(
        order_id=order_id,
        variant_id=variant_id,
        quantity=quantity,
        unit_price=unit_price,
    )
    db.add(item)
    return item


# ----------------------------- Ventas ---------------------------------
def get_sale(db: Session, sale_id: int) -> Sale | None:
    return db.get(Sale, sale_id)


def get_sale_by_order(db: Session, order_id: int) -> Sale | None:
    return db.execute(
        select(Sale).where(Sale.order_id == order_id)
    ).scalar_one_or_none()


def list_sales(
    db: Session, *, offset: int, limit: int
) -> tuple[list[Sale], int]:
    total = db.execute(select(func.count()).select_from(Sale)).scalar_one()
    stmt = (
        select(Sale)
        .order_by(Sale.created_at.desc(), Sale.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all()), total
