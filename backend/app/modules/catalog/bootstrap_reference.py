"""Carga idempotente del catálogo entregado por el dueño, sin inventar stock.

Ejecutar explícitamente: python -m app.modules.catalog.bootstrap_reference
No sobrescribe productos, precios ni variantes existentes.
"""

import json
from decimal import Decimal
from pathlib import Path

from sqlalchemy import select

from app.db import registry  # noqa: F401
from app.db.session import SessionLocal
from app.modules.catalog.models import Category, Product, ProductVariant
from app.modules.pricing.models import PriceList, ProductPrice


def run():
    rows = json.loads(
        Path(__file__).with_name("reference_products.json").read_text(encoding="utf-8")
    )
    with SessionLocal() as db:
        price_list = db.scalar(select(PriceList).where(PriceList.code == "MINORISTA"))
        if price_list is None:
            price_list = PriceList(code="MINORISTA", name="Venta minorista", currency="PEN")
            db.add(price_list)
            db.flush()
        for row in rows:
            product = db.scalar(select(Product).where(Product.sku == row["id"]))
            if product is not None:
                continue
            category_name = (
                f"{row['category']} · {'Niñas' if row['collection'] == 'girls' else 'Niños'}"
            )
            category = db.scalar(select(Category).where(Category.name == category_name))
            if category is None:
                category = Category(
                    name=category_name, slug=f"{row['collection']}-{row['category'].lower()}"
                )
                db.add(category)
                db.flush()
            product = Product(sku=row["id"], name=row["name"], category_id=category.id)
            db.add(product)
            db.flush()
            for size in row["sizes"]:
                for index, color in enumerate(row["colors"]):
                    variant = ProductVariant(
                        product_id=product.id,
                        sku=f"{row['id']}-T{size}-C{index + 1}",
                        size=str(size),
                        color=color,
                    )
                    db.add(variant)
                    db.flush()
                    db.add(
                        ProductPrice(
                            variant_id=variant.id,
                            price_list_id=price_list.id,
                            price=Decimal(row["price"]),
                        )
                    )
        db.commit()
    print("Catálogo de referencia cargado. Stock inicial: sin movimientos.")


if __name__ == "__main__":
    run()
