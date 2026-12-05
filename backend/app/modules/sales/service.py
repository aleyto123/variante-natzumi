"""Servicio del módulo ventas: pedidos, ítems y ventas.

Separa PEDIDO (intención) de VENTA (hecho concretado), ver docs/02-modelo-datos.md §8.

Ciclo de estados del pedido (ver `models.ORDER_STATUSES`):
    DRAFT -> CONFIRMED -> COMPLETED
    DRAFT/CONFIRMED -> CANCELLED

Reglas de dominio:
- El precio del ítem se congela (snapshot) al agregarlo a partir de la lista
  de precios del pedido. Si el ítem ya tiene precio y se cambia, se recalcula.
- Al CONFIRMAR: se bloquea el stock de cada variante (FOR UPDATE vía
  inventory.apply_movement), se valida stock, se descuenta y se crea la `Sale`.
  Todo en una única transacción: si falta stock de cualquier ítem -> ROLLBACK.
- Al COMPLETAR: solo marca el pedido como entregado (el stock ya bajó al confirmar).
- Al CANCELAR: si estaba CONFIRMED, se reversa el stock (tipo RETURN, suma) y se
  elimina... no: se marca la venta como anulada mediante el pedido CANCELLED.

La venta (Sale) es 1:1 con el pedido confirmado (order_id UNIQUE).
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.modules.catalog import repository as catalog_repo
from app.modules.inventory import service as inventory_service
from app.modules.pricing import repository as pricing_repo
from app.modules.sales import repository as repo
from app.modules.sales import schemas
from app.modules.sales.models import Order, Sale


def _generate_code() -> str:
    """Genera un código de pedido único y legible."""
    return f"PED-{datetime.now(timezone.utc):%Y%m%d}-{uuid.uuid4().hex[:6].upper()}"


def _ensure_draft(order: Order) -> None:
    """Solo se pueden modificar pedidos en DRAFT."""
    if order.status != "DRAFT":
        raise ConflictError("Solo se pueden modificar pedidos en estado DRAFT.")


def _resolve_unit_price(
    db: Session, order: Order, variant_id: int, explicit: Decimal | None
) -> Decimal:
    """Determina el precio unitario del ítem.

    Prioriza el precio explícito si viene; si no, lo busca en la lista de
    precios del pedido. Si no hay forma de resolverlo -> error de dominio.
    """
    if explicit is not None:
        return explicit

    if order.price_list_id is None:
        raise ValidationError(
            "El ítem no tiene precio y el pedido no tiene lista de precios asignada."
        )

    price = pricing_repo.get_price_by_combo(db, variant_id, order.price_list_id)
    if price is None:
        raise ValidationError(
            "La variante no tiene precio definido en la lista del pedido; "
            "envíe 'unit_price' o configure el precio."
        )
    return Decimal(price.price)


def _recalculate_total(db: Session, order: Order) -> None:
    """Recalcula y guarda el total del pedido desde sus ítems."""
    repo.recalculate_total(db, order)


# ======================================================================
# CLIENTES
# ======================================================================
def create_customer(db: Session, data: schemas.CustomerCreate) -> schemas.CustomerRead:
    customer = repo.add_customer(
        db,
        name=data.name,
        doc_type=data.doc_type,
        doc_number=data.doc_number,
        email=data.email,
        phone=data.phone,
        address=data.address,
    )
    db.commit()
    db.refresh(customer)
    return schemas.CustomerRead.model_validate(customer)


def update_customer(
    db: Session, customer_id: int, data: schemas.CustomerUpdate
) -> schemas.CustomerRead:
    customer = repo.get_customer(db, customer_id)
    if customer is None:
        raise NotFoundError("El cliente no existe.")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(customer, field, value)
    db.commit()
    db.refresh(customer)
    return schemas.CustomerRead.model_validate(customer)


def get_customer(db: Session, customer_id: int) -> schemas.CustomerRead:
    customer = repo.get_customer(db, customer_id)
    if customer is None:
        raise NotFoundError("El cliente no existe.")
    return schemas.CustomerRead.model_validate(customer)


# ======================================================================
# PEDIDOS
# ======================================================================
def create_order(db: Session, data: schemas.OrderCreate, user_id: int) -> schemas.OrderDetail:
    customer = repo.get_customer(db, data.customer_id) if data.customer_id is not None else None
    if data.customer_id is not None and customer is None:
        raise NotFoundError("El cliente no existe.")
    if (
        data.price_list_id is not None
        and pricing_repo.get_price_list(db, data.price_list_id) is None
    ):
        raise NotFoundError("La lista de precios no existe.")

    code = data.code or _generate_code()
    if repo.get_order_by_code(db, code) is not None:
        raise ConflictError("Ya existe un pedido con ese código.")

    order = repo.add_order(
        db,
        code=code,
        customer_id=data.customer_id,
        price_list_id=data.price_list_id,
        notes=data.notes,
        created_by=user_id,
    )
    if customer is not None and not order.is_counter_sale:
        order.delivery_name = customer.name
        order.delivery_phone = customer.phone
        order.delivery_address = customer.address
    db.commit()
    db.refresh(order)
    return _to_detail(order)


def get_order(db: Session, order_id: int) -> schemas.OrderDetail:
    order = repo.get_order(db, order_id)
    if order is None:
        raise NotFoundError("El pedido no existe.")
    return _to_detail(order)


def add_item(db: Session, order_id: int, data: schemas.ItemCreate) -> schemas.OrderDetail:
    order = repo.get_order(db, order_id)
    if order is None:
        raise NotFoundError("El pedido no existe.")
    _ensure_draft(order)

    if catalog_repo.get_variant(db, data.variant_id) is None:
        raise NotFoundError("La variante no existe.")

    unit_price = _resolve_unit_price(db, order, data.variant_id, data.unit_price)

    existing = repo.find_item(db, order_id, data.variant_id)
    if existing is not None:
        # Acumula cantidad y actualiza el precio snapshot.
        existing.quantity += data.quantity
        existing.unit_price = unit_price
    else:
        repo.add_item(
            db,
            order_id=order_id,
            variant_id=data.variant_id,
            quantity=data.quantity,
            unit_price=unit_price,
        )

    db.flush()
    _recalculate_total(db, order)
    db.commit()
    db.refresh(order)
    return _to_detail(order)


def update_item(
    db: Session, order_id: int, item_id: int, data: schemas.ItemUpdate
) -> schemas.OrderDetail:
    order = repo.get_order(db, order_id)
    if order is None:
        raise NotFoundError("El pedido no existe.")
    _ensure_draft(order)

    item = repo.get_item(db, item_id)
    if item is None or item.order_id != order_id:
        raise NotFoundError("El ítem no existe en este pedido.")

    if data.quantity is not None:
        item.quantity = data.quantity
    if data.unit_price is not None:
        item.unit_price = data.unit_price

    db.flush()
    _recalculate_total(db, order)
    db.commit()
    db.refresh(order)
    return _to_detail(order)


def remove_item(db: Session, order_id: int, item_id: int) -> schemas.OrderDetail:
    order = repo.get_order(db, order_id)
    if order is None:
        raise NotFoundError("El pedido no existe.")
    _ensure_draft(order)

    item = repo.get_item(db, item_id)
    if item is None or item.order_id != order_id:
        raise NotFoundError("El ítem no existe en este pedido.")

    db.delete(item)
    db.flush()
    _recalculate_total(db, order)
    db.commit()
    db.refresh(order)
    return _to_detail(order)


def confirm_order(
    db: Session, order_id: int, user_id: int, payment_method: str | None = None
) -> schemas.OrderDetail:
    """Confirma el pedido: descuenta stock y crea la venta (transaccional).

    Todo dentro de una única transacción. Si algún ítem no tiene stock,
    `apply_movement` lanza ConflictError y NO se hace commit -> ROLLBACK.
    """
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None:
        raise NotFoundError("El pedido no existe.")
    if order.status != "DRAFT":
        raise ConflictError("Solo se puede confirmar un pedido en estado DRAFT.")
    if not order.items:
        raise ValidationError("No se puede confirmar un pedido sin ítems.")

    try:
        for item in order.items:
            inventory_service.apply_movement(
                db,
                variant_id=item.variant_id,
                movement_type="SALE",
                quantity=item.quantity,
                reference_type="order",
                reference_id=str(order.id),
                reason=f"Venta pedido {order.code}",
                user_id=user_id,
            )

        order.status = "CONFIRMED"
        order.confirmed_at = datetime.now(timezone.utc)
        if payment_method:
            order.notes = "\n".join(filter(None, (order.notes, f"Método de pago: {payment_method}")))

        sale = Sale(order_id=order.id, total=order.total, created_by=user_id)
        db.add(sale)
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(order)
    return _to_detail(order)


def complete_order(db: Session, order_id: int, user_id: int | None = None) -> schemas.OrderDetail:
    order = db.get(Order, order_id, with_for_update=True)
    if order is None:
        raise NotFoundError("El pedido no existe.")
    if order.status != "CONFIRMED":
        raise ConflictError("Solo se puede cerrar una venta confirmada.")
    order.status = "COMPLETED"
    order.completed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(order)
    return _to_detail(order)


def cancel_order(db: Session, order_id: int, reason: str, user_id: int) -> schemas.OrderDetail:
    """Cancela el pedido. Si estaba CONFIRMED, reversa el stock (tipo RETURN)."""
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None:
        raise NotFoundError("El pedido no existe.")
    if order.status == "CANCELLED":
        raise ConflictError("El pedido ya está cancelado.")
    if order.status == "COMPLETED":
        raise ConflictError("No se puede cancelar un pedido ya completado.")

    try:
        if order.status == "CONFIRMED":
            # Reversa el stock que se descontó al confirmar.
            for item in order.items:
                inventory_service.apply_movement(
                    db,
                    variant_id=item.variant_id,
                    movement_type="RETURN",
                    quantity=item.quantity,
                    reference_type="order_cancel",
                    reference_id=str(order.id),
                    reason=f"Anulación pedido {order.code}: {reason}",
                    user_id=user_id,
                )
            # Elimina la venta asociada (el pedido anulado deja de ser venta).
            sale = repo.get_sale_by_order(db, order.id)
            if sale is not None:
                db.delete(sale)

        order.status = "CANCELLED"
        order.notes = (order.notes or "") + f"\n[CANCELADO] {reason}"
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(order)
    return _to_detail(order)


# ======================================================================
# VENTAS
# ======================================================================
def get_sale(db: Session, sale_id: int) -> schemas.SaleRead:
    sale = repo.get_sale(db, sale_id)
    if sale is None:
        raise NotFoundError("La venta no existe.")
    return schemas.SaleRead.model_validate(sale)


# ======================================================================
# Helpers internos
# ======================================================================
def _to_detail(order: Order) -> schemas.OrderDetail:
    """Datos de la prenda para atender el pedido sin códigos internos de variante."""
    from sqlalchemy.orm import object_session

    from app.modules.catalog.models import ProductVariant

    db = object_session(order)
    variants = (
        {
            v.id: v
            for v in db.scalars(
                select(ProductVariant).where(
                    ProductVariant.id.in_([i.variant_id for i in order.items])
                )
            )
        }
        if db
        else {}
    )
    base = schemas.OrderRead.model_validate(order)
    items = []
    for item in order.items:
        value = schemas.ItemRead.model_validate(item).model_dump()
        variant = variants.get(item.variant_id)
        if variant:
            value.update(name=variant.product.name, size=variant.size, color=variant.color)
        items.append(schemas.ItemRead(**value))
    return schemas.OrderDetail(**base.model_dump(), items=items)
