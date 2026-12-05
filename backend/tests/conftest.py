"""Configuración común de pytest.

Fija variables de entorno de prueba ANTES de importar la app, para que los
tests sean deterministas y no dependan del entorno del desarrollador.
"""

from __future__ import annotations

import os
from secrets import token_urlsafe

# Deben definirse antes de que se importe app.core.config.
os.environ.setdefault("LKM_ENVIRONMENT", "test")
os.environ.setdefault("LKM_DEBUG", "false")
os.environ.setdefault("LKM_JWT_SECRET", token_urlsafe(32))
os.environ.setdefault(
    "LKM_DATABASE_URL", "postgresql+psycopg://localhost:5432/lineakids_test"
)
