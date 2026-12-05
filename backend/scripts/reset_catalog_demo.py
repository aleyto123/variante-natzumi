"""Restablece el catálogo inicial autorizado de 10 productos y 400 unidades."""

import argparse
import json
from decimal import Decimal
from pathlib import Path

from sqlalchemy import delete, func, select, text

from app.core.config import get_settings
from app.db import registry  # noqa: F401
from app.db.session import SessionLocal
from app.modules.auth.models import User
from app.modules.catalog.models import Category, Product, ProductImage, ProductVariant
from app.modules.catalog.storage import delete_image, save_image
from app.modules.inventory.models import Inventory
from app.modules.inventory.service import apply_movement
from app.modules.pricing.models import PriceHistory, PriceList, ProductPrice


def reset_catalog(source: Path) -> None:
    if get_settings().ENVIRONMENT != "development":
        raise RuntimeError("Este reemplazo solamente se permite en desarrollo.")
    manifest = Path(__file__).resolve().parents[1] / "app/modules/catalog/reference_products.json"
    if not manifest.exists():
        # Also supports copying this script into the running API container.
        manifest = Path("/app/app/modules/catalog/reference_products.json")
    rows = json.loads(manifest.read_text(encoding="utf-8-sig"))
    if len(rows) != 10 or len({row["id"] for row in rows}) != 10:
        raise RuntimeError("Se requieren exactamente diez productos diferentes.")
    for row in rows:
        if len(row["sizes"]) * len(row["colors"]) != 4 or row["stock_per_variant"] != 10:
            raise RuntimeError("Cada producto debe tener cuatro variantes de diez unidades.")
        if not (source / row["image"]).is_file():
            raise RuntimeError(f"Falta la imagen de {row['id']}.")

    saved = []
    old_files = []
    try:
        for row in rows:
            saved.append(save_image((source / row["image"]).read_bytes()))
        with SessionLocal.begin() as db:
            db.execute(text(
                "LOCK TABLE products, product_variants, orders, sales, "
                "production_orders, fabric_cuts, fabric_quotes IN ACCESS EXCLUSIVE MODE"
            ))
            for table in ("orders", "sales", "production_orders", "fabric_cuts", "fabric_quotes"):
                if db.scalar(text(f"SELECT EXISTS (SELECT 1 FROM {table})")):
                    raise RuntimeError(
                        "Existen operaciones comerciales. Revisar sus referencias antes de restablecer el catálogo."
                    )
            old_files = list(db.scalars(select(ProductImage.url)))
            db.execute(delete(Product))
            price_list = db.scalar(select(PriceList).where(PriceList.code == "MINORISTA"))
            if price_list is None:
                price_list = PriceList(code="MINORISTA", name="Minorista", currency="PEN")
                db.add(price_list)
                db.flush()
            price_list.is_active = True
            actor_id = db.scalar(select(User.id).where(User.username == "dueno"))

            for row, reference in zip(rows, saved, strict=True):
                slug = f"{row['collection']}-{row['category'].lower()}"
                category = db.scalar(select(Category).where(Category.slug == slug))
                if category is None:
                    audience = "Niños" if row["collection"] == "boys" else "Niñas"
                    category = Category(name=f"{row['category']} · {audience}", slug=slug)
                    db.add(category)
                    db.flush()
                category.is_active = True
                product = Product(
                    sku=row["id"], name=row["name"], category_id=category.id,
                    description=f"{row['name']}. Disponible en tallas 4, 6, 8 y 10.",
                    is_active=True,
                )
                db.add(product)
                db.flush()
                db.add(ProductImage(product_id=product.id, url=reference, position=0))
                for size in row["sizes"]:
                    for color_index, color in enumerate(row["colors"], start=1):
                        variant = ProductVariant(
                            product_id=product.id, sku=f"{row['id']}-T{size}-C{color_index}",
                            size=str(size), color=color, is_active=True,
                        )
                        db.add(variant)
                        db.flush()
                        apply_movement(
                            db, variant_id=variant.id, movement_type="IN",
                            quantity=row["stock_per_variant"], user_id=actor_id,
                            reference_type="CATALOG_SETUP", reference_id="initial-10-v1",
                            reason="Restablecimiento autorizado de diez productos y cuatro variantes por producto.",
                        )
                        price = Decimal(row["price"])
                        db.add_all([
                            ProductPrice(variant_id=variant.id, price_list_id=price_list.id, price=price),
                            PriceHistory(variant_id=variant.id, price_list_id=price_list.id, new_price=price, user_id=actor_id),
                        ])
            db.flush()
            counts = (
                db.scalar(select(func.count(Product.id))),
                db.scalar(select(func.count(ProductVariant.id))),
                db.scalar(select(func.count(ProductImage.id))),
                db.scalar(select(func.sum(Inventory.quantity))),
            )
            if counts != (10, 40, 10, 400):
                raise RuntimeError(f"El catálogo no quedó completo: {counts}")
    except Exception:
        for reference in saved:
            delete_image(reference)
        raise
    for reference in old_files:
        delete_image(reference)
    print("Catálogo restablecido: 10 productos, 40 variantes, 10 imágenes y 400 unidades.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--images", type=Path, required=True)
    parser.add_argument("--replace-demo-data", action="store_true", required=True)
    args = parser.parse_args()
    reset_catalog(args.images.resolve())
