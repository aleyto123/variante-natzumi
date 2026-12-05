"""Endpoints del módulo catálogo (/api/v1).

Lecturas públicas (catálogo visible); escrituras protegidas por RBAC
(permiso `catalog:write`).
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError, PermissionDeniedError
from app.db.session import get_db
from app.modules.auth.dependencies import require_permission
from app.modules.auth.schemas import CurrentUser
from app.modules.catalog import repository as repo
from app.modules.catalog import schemas, service
from app.modules.catalog.labels import router as labels_router
from app.modules.catalog.models import Product, ProductImage
from app.modules.catalog.storage import image_url
from app.shared.responses import ok, paginated

router = APIRouter(tags=["catalog"])
router.include_router(labels_router)


# ----------------------------- Categorías -----------------------------
@router.get("/categories")
def list_categories(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    only_active: bool = Query(False),
    db: Session = Depends(get_db),
    with_products: bool = False,
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_categories(
        db, offset=offset, limit=page_size, only_active=only_active
    )
    data = [schemas.CategoryRead.model_validate(c).model_dump() for c in items]
    if with_products and items:
        ids = [category.id for category in items]
        counts = dict(db.execute(
            select(Product.category_id, func.count(Product.id))
            .where(Product.category_id.in_(ids))
            .group_by(Product.category_id)
        ).all())
        thumbnails: dict[int, str] = {}
        for category_id, url in db.execute(
            select(Product.category_id, ProductImage.url)
            .join(ProductImage, ProductImage.product_id == Product.id)
            .where(Product.category_id.in_(ids))
            .order_by(Product.is_active.desc(), Product.id, ProductImage.variant_id.is_not(None), ProductImage.position, ProductImage.id)
        ):
            thumbnails.setdefault(category_id, image_url(url))
        for row in data:
            row.update(product_count=counts.get(row["id"], 0), image_url=thumbnails.get(row["id"]))
    return paginated(data, page=page, page_size=page_size, total_items=total)


@router.post("/categories", status_code=201)
def create_category(
    payload: schemas.CategoryCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("catalog:write")),
) -> dict:
    category = service.create_category(db, payload)
    return ok(schemas.CategoryRead.model_validate(category).model_dump())


@router.patch("/categories/{category_id}")
def update_category(
    category_id: int,
    payload: schemas.CategoryUpdate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("catalog:write")),
) -> dict:
    category = service.update_category(db, category_id, payload)
    return ok(schemas.CategoryRead.model_validate(category).model_dump())


# ----------------------------- Productos ------------------------------
@router.get("/products")
def list_products(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: str | None = Query(None),
    category_id: int | None = Query(None),
    only_active: bool = Query(False),
    db: Session = Depends(get_db),
) -> dict:
    offset = (page - 1) * page_size
    items, total = repo.list_products(
        db,
        offset=offset,
        limit=page_size,
        search=search,
        category_id=category_id,
        only_active=only_active,
    )
    thumbnails: dict[int, str] = {}
    if items:
        images = db.scalars(
            select(ProductImage)
            .where(ProductImage.product_id.in_([product.id for product in items]))
            .order_by(ProductImage.variant_id.is_not(None), ProductImage.position, ProductImage.id)
        )
        for image in images:
            thumbnails.setdefault(image.product_id, image_url(image.url))
    data = [
        {**schemas.ProductRead.model_validate(product).model_dump(), "image_url": thumbnails.get(product.id)}
        for product in items
    ]
    return paginated(data, page=page, page_size=page_size, total_items=total)


@router.get("/products/{product_id}")
def get_product(product_id: int, db: Session = Depends(get_db)) -> dict:
    product = repo.get_product(db, product_id)
    if product is None:
        raise NotFoundError("El producto no existe.")
    detail = schemas.ProductDetail(
        **schemas.ProductRead.model_validate(product).model_dump(),
        variants=[schemas.VariantRead.model_validate(v) for v in product.variants],
        images=[schemas.ImageRead.model_validate(i) for i in repo.list_images(db, product_id)],
    )
    return ok(detail.model_dump(mode="json"))


@router.post("/products", status_code=201)
def create_product(
    payload: schemas.ProductCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("catalog:write")),
) -> dict:
    product = service.create_product(db, payload)
    return ok(schemas.ProductRead.model_validate(product).model_dump())


@router.patch("/products/{product_id}")
def update_product(
    product_id: int,
    payload: schemas.ProductUpdate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("catalog:write")),
) -> dict:
    product = service.update_product(db, product_id, payload)
    return ok(schemas.ProductRead.model_validate(product).model_dump())


@router.delete("/products/{product_id}")
def remove_product(
    product_id: int,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_permission("catalog:write")),
) -> dict:
    if not {"DUENO", "ADMIN"}.intersection(user.roles):
        raise PermissionDeniedError("Solo el dueño puede eliminar productos.")
    return ok(service.remove_product(db, product_id, user.id))


# ----------------------------- Variantes ------------------------------
@router.get("/products/{product_id}/variants")
def list_variants(product_id: int, db: Session = Depends(get_db)) -> dict:
    product = repo.get_product(db, product_id)
    if product is None:
        raise NotFoundError("El producto no existe.")
    items = repo.list_variants(db, product_id)
    data = [schemas.VariantRead.model_validate(v).model_dump() for v in items]
    return ok(data)


@router.post("/products/{product_id}/variants", status_code=201)
def create_variant(
    product_id: int,
    payload: schemas.VariantCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("catalog:write")),
) -> dict:
    variant = service.create_variant(db, product_id, payload)
    return ok(schemas.VariantRead.model_validate(variant).model_dump())


@router.patch("/variants/{variant_id}")
def update_variant(
    variant_id: int,
    payload: schemas.VariantUpdate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("catalog:write")),
) -> dict:
    variant = service.update_variant(db, variant_id, payload)
    return ok(schemas.VariantRead.model_validate(variant).model_dump())


# ----------------------------- Imágenes -------------------------------
@router.post("/products/{product_id}/images", status_code=201)
def add_image(
    product_id: int,
    payload: schemas.ImageCreate,
    db: Session = Depends(get_db),
    _=Depends(require_permission("catalog:write")),
) -> dict:
    image = service.add_image(db, product_id, payload)
    return ok(schemas.ImageRead.model_validate(image).model_dump())


@router.post("/products/{product_id}/images/upload", status_code=201)
def upload_image(
    product_id: int,
    file: UploadFile = File(...),
    variant_id: int | None = Form(None),
    db: Session = Depends(get_db),
    _=Depends(require_permission("catalog:write")),
) -> dict:
    image = service.upload_image(db, product_id, file.file, variant_id)
    return ok(schemas.ImageRead.model_validate(image).model_dump())


@router.delete("/products/{product_id}/images/{image_id}")
def remove_image(
    product_id: int,
    image_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_permission("catalog:write")),
) -> dict:
    service.remove_image(db, product_id, image_id)
    return ok({"deleted": True})
