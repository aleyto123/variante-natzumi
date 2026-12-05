from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.modules.auth.dependencies import require_permission
from app.modules.catalog.models import Product, ProductImage, ProductVariant
from app.modules.catalog.storage import image_url as public_image_url
from app.modules.fabric.models import FabricRoll
from app.modules.inventory.models import Inventory
from app.modules.operations.models import FabricCut, FabricQuote
from app.modules.production.models import ProductionOrder
from app.modules.sales.models import Customer, Order, OrderItem, Sale
from app.shared.responses import ok

router = APIRouter(tags=["reports"])


@router.get("/reports/overview")
def overview(db: Session = Depends(get_db), _=Depends(require_permission("reports:read")),
             months: int = Query(6, ge=3, le=12)) -> dict:
    now = datetime.now(timezone(timedelta(hours=-5)))
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    def month_at(offset: int) -> datetime:
        absolute = now.year * 12 + now.month - 1 + offset
        return month_start.replace(year=absolute // 12, month=absolute % 12 + 1)
    keys = [month_at(offset).strftime("%Y-%m") for offset in range(1 - months, 1)]
    month_key = func.to_char(func.timezone("America/Lima", Sale.created_at), "YYYY-MM")
    monthly_rows = db.execute(select(month_key, func.sum(Sale.total), func.count(Sale.id))
                             .where(Sale.created_at >= month_at(1 - months), Sale.created_at < month_at(1))
                             .group_by(month_key).order_by(month_key)).all()
    monthly = {month: {"month": month, "total": total, "count": count}
               for month, total, count in monthly_rows}
    sales_month = db.scalar(select(func.coalesce(func.sum(Sale.total), 0)).where(
        Sale.created_at >= month_start, Sale.created_at < month_at(1)))
    previous_month = db.scalar(select(func.coalesce(func.sum(Sale.total), 0)).where(
        Sale.created_at >= month_at(-1), Sale.created_at < month_start))
    image_url = select(ProductImage.url).where(ProductImage.product_id == Product.id).order_by(
        ProductImage.position, ProductImage.id).limit(1).scalar_subquery()
    top_query = (select(Product.id, Product.sku, Product.name, func.sum(OrderItem.quantity),
                        func.sum(OrderItem.quantity * OrderItem.unit_price), image_url)
                 .join(ProductVariant, ProductVariant.product_id == Product.id)
                 .join(OrderItem, OrderItem.variant_id == ProductVariant.id)
                 .join(Order, Order.id == OrderItem.order_id).join(Sale, Sale.order_id == Order.id)
                 .group_by(Product.id).order_by(func.sum(OrderItem.quantity).desc(),
                                               func.sum(OrderItem.quantity * OrderItem.unit_price).desc(), Product.id))
    top_all = db.execute(top_query.limit(8)).all()
    top_month = db.execute(top_query.where(Sale.created_at >= month_start, Sale.created_at < month_at(1)).limit(3)).all()
    item_count = select(func.coalesce(func.sum(OrderItem.quantity), 0)).where(
        OrderItem.order_id == Order.id).scalar_subquery()
    recent = db.execute(select(Order.id, Order.code, Order.status, Order.total, Order.created_at,
                               Customer.name, item_count, Order.notes)
                        .outerjoin(Customer, Customer.id == Order.customer_id)
                        .order_by(Order.created_at.desc(), Order.id.desc()).limit(5)).all()
    cuts = db.execute(select(func.coalesce(func.sum(FabricCut.net_meters), 0),
                             func.coalesce(func.sum(FabricCut.waste_meters), 0),
                             func.coalesce(func.sum(FabricCut.remnant_meters), 0))).one()
    purchases = db.scalar(select(func.coalesce(func.sum(FabricQuote.meters * FabricQuote.price_per_meter), 0))
                          .where(FabricQuote.status == "RECEIVED"))
    demo_sales = db.scalar(select(func.count(Sale.id)).join(Order, Order.id == Sale.order_id)
                           .where(Order.notes.startswith("[DEMO OWNER DASHBOARD V1]")))
    return ok({
        "as_of_month": month_start.strftime("%Y-%m"), "timezone": "America/Lima",
        "sales_total": db.scalar(select(func.coalesce(func.sum(Sale.total), 0))),
        "sales_count": db.scalar(select(func.count(Sale.id))),
        "sales_month": sales_month, "sales_previous_month": previous_month,
        "sales_growth_percent": (sales_month - previous_month) / previous_month * 100 if previous_month else None,
        "customers": db.scalar(select(func.count(Customer.id))),
        "pending_orders": db.scalar(select(func.count(Order.id)).where(Order.status == "DRAFT")),
        "stock_units": db.scalar(select(func.coalesce(func.sum(Inventory.quantity), 0))),
        "active_production": db.scalar(select(func.count(ProductionOrder.id)).where(
            ProductionOrder.status.in_(["PLANNED", "IN_PROGRESS"]))),
        "fabric_meters": db.scalar(select(func.coalesce(func.sum(FabricRoll.remaining_meters), 0))
                                   .where(FabricRoll.is_active.is_(True))),
        "pending_fabric_purchases": db.scalar(select(func.count(FabricQuote.id)).where(
            FabricQuote.status.in_(["OPEN", "PURCHASED"]))),
        "purchases_total": purchases, "net_meters": cuts[0], "waste_meters": cuts[1], "remnant_meters": cuts[2],
        "monthly": [monthly.get(key, {"month": key, "total": Decimal("0"), "count": 0}) for key in keys],
        "top_products": [{"name": n, "quantity": q, "total": t} for _, _, n, q, t, _ in top_all],
        "top_products_month": [{"id": i, "sku": sku, "name": n, "quantity": q, "total": t,
                                "unit_price": t / q, "image_url": public_image_url(image) if image else None} for i, sku, n, q, t, image in top_month],
        "recent_orders": [{"id": i, "code": code, "status": status, "total": total,
                           "created_at": created.isoformat(), "customer": customer or "Venta de mostrador",
                           "quantity": quantity, "demo": bool(notes and notes.startswith("[DEMO OWNER DASHBOARD V1]"))}
                          for i, code, status, total, created, customer, quantity, notes in recent],
        "demo_sales_count": demo_sales,
    })


@router.get("/reports/search")
def owner_search(q: str = Query(min_length=2, max_length=100), db: Session = Depends(get_db),
                 _=Depends(require_permission("reports:read"))) -> dict:
    term = q.strip()
    if len(term) < 2:
        return ok([])
    pattern = f"%{term}%"
    products = db.execute(select(Product.id, Product.name, Product.sku)
                          .where(or_(Product.name.ilike(pattern), Product.sku.ilike(pattern)))
                          .order_by(Product.name, Product.id).limit(5)).all()
    orders = db.execute(select(Order.id, Order.code, Customer.name).outerjoin(Customer)
                        .where(or_(Order.code.ilike(pattern), Customer.name.ilike(pattern)))
                        .order_by(Order.created_at.desc(), Order.id.desc()).limit(5)).all()
    customers = db.execute(select(Customer.id, Customer.name).where(Customer.name.ilike(pattern))
                           .order_by(Customer.name, Customer.id).limit(5)).all()
    return ok([
        *[{"type": "Producto", "id": i, "label": n, "detail": sku, "href": f"/admin/productos/{i}"} for i, n, sku in products],
        *[{"type": "Pedido", "id": i, "label": code, "detail": name or "Mostrador", "href": "/admin/pedidos"} for i, code, name in orders],
        *[{"type": "Cliente", "id": i, "label": n, "detail": "Cliente registrado", "href": "/admin/clientes"} for i, n in customers],
    ])

@router.get("/reports/customers")
def customers(db: Session = Depends(get_db), _=Depends(require_permission("reports:read"))) -> dict:
    rows = db.execute(
        select(
            Customer.id,
            Customer.name,
            Customer.email,
            Customer.phone,
            Customer.created_at,
            Customer.is_active,
            func.count(Sale.id),
            func.coalesce(func.sum(Sale.total), 0),
            func.max(Sale.created_at),
        )
        .outerjoin(Order, Order.customer_id == Customer.id)
        .outerjoin(Sale, Sale.order_id == Order.id)
        .group_by(Customer.id)
        .order_by(func.coalesce(func.sum(Sale.total), 0).desc(), Customer.id)
    ).all()
    return ok(
        [
            {
                "id": i,
                "name": n,
                "email": e,
                "phone": p,
                "created_at": created.isoformat(),
                "is_active": active,
                "purchases": count,
                "total": total,
                "last_purchase": last.isoformat() if last else None,
                "segment": "Recurrente"
                if count >= 2
                else "Primera compra"
                if count == 1
                else "Sin compras",
            }
            for i, n, e, p, created, active, count, total, last in rows
        ]
    )
