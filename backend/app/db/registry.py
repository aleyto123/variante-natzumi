"""Registro central de modelos.

Importa todos los modelos del proyecto para que se registren en
Base.metadata. Esto permite que Alembic (autogenerate) y cualquier
herramienta que inspeccione la metadata vean TODAS las tablas.

Al agregar un nuevo módulo de dominio, importar aquí su `models`.
"""

from __future__ import annotations

# Importar por efecto secundario (registro en Base.metadata).
from app.modules.auth import models as auth_models  # noqa: F401
from app.modules.catalog import models as catalog_models  # noqa: F401
from app.modules.complaints import models as complaints_models  # noqa: F401
from app.modules.fabric import models as fabric_models  # noqa: F401
from app.modules.inventory import models as inventory_models  # noqa: F401
from app.modules.operations import models as operations_models  # noqa: F401
from app.modules.pricing import models as pricing_models  # noqa: F401
from app.modules.production import models as production_models  # noqa: F401
from app.modules.sales import models as sales_models  # noqa: F401

__all__ = [
    "auth_models",
    "catalog_models",
    "fabric_models",
    "inventory_models",
    "pricing_models",
    "production_models",
    "sales_models",
]
