from fastapi import APIRouter

from app.modules.assistant import router as assistant_router
from app.modules.auth.accounts import router as accounts_router
from app.modules.auth.router import router as auth_router
from app.modules.catalog.router import router as catalog_router
from app.modules.complaints.router import router as complaints_router
from app.modules.fabric.router import router as fabric_router
from app.modules.inventory.router import router as inventory_router
from app.modules.operations.reports import router as reports_router
from app.modules.operations.router import router as operations_router
from app.modules.operations.tools import router as tools_router
from app.modules.pricing.router import router as pricing_router
from app.modules.production.router import router as production_router
from app.modules.sales.router import router as sales_router
from app.modules.sales.shop import router as shop_router

api_v1_router = APIRouter()
api_v1_router.include_router(assistant_router)
api_v1_router.include_router(auth_router)
api_v1_router.include_router(catalog_router)
api_v1_router.include_router(inventory_router)
api_v1_router.include_router(fabric_router)
api_v1_router.include_router(production_router)
api_v1_router.include_router(pricing_router)
api_v1_router.include_router(sales_router)
api_v1_router.include_router(accounts_router)
api_v1_router.include_router(operations_router)
api_v1_router.include_router(reports_router)
api_v1_router.include_router(shop_router)

api_v1_router.include_router(tools_router)

api_v1_router.include_router(complaints_router)
