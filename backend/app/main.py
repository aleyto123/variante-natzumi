"""Punto de arranque de la API (FastAPI).

- Registra logging, manejadores de error, CORS y el router /api/v1.
- Expone un endpoint de salud para monitoreo.
"""

from __future__ import annotations

import mimetypes

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.modules.catalog.storage import storage_root
from app.shared.responses import ok

settings = get_settings()


def create_app() -> FastAPI:
    configure_logging()

    app = FastAPI(
        title=settings.APP_NAME,
        version="0.1.0",
        docs_url="/docs" if not settings.is_production else None,
        redoc_url="/redoc" if not settings.is_production else None,
        openapi_url="/openapi.json" if not settings.is_production else None,
    )

    # CORS: solo orígenes explícitos definidos en entorno.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)

    app.include_router(api_v1_router, prefix=settings.API_V1_PREFIX)
    media_directory = storage_root()
    media_directory.mkdir(parents=True, exist_ok=True)
    mimetypes.add_type("image/webp", ".webp")
    app.mount(
        f"{settings.API_V1_PREFIX}/media",
        StaticFiles(directory=media_directory),
        name="product-media",
    )

    @app.get("/health", tags=["system"])
    def health() -> dict:
        return ok({"status": "healthy", "environment": settings.ENVIRONMENT})

    return app


app = create_app()
