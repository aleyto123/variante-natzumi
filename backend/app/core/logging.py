"""Configuración de logging estructurado.

Reglas (ver prompt maestro §33):
- NUNCA registrar contraseñas, tokens, secretos ni datos sensibles.
- Logs útiles para diagnosticar errores, operaciones y rendimiento.
"""

from __future__ import annotations

import logging
import sys

from app.core.config import get_settings

_LOG_FORMAT = "%(asctime)s %(levelname)s %(name)s %(message)s"


def configure_logging() -> None:
    """Configura el logging raíz una sola vez al arranque."""
    settings = get_settings()
    level = logging.DEBUG if settings.DEBUG else logging.INFO

    root = logging.getLogger()
    root.setLevel(level)

    # Evita duplicar handlers en recargas (uvicorn --reload).
    if root.handlers:
        root.handlers.clear()

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(logging.Formatter(_LOG_FORMAT))
    root.addHandler(handler)

    # Reduce ruido de librerías de terceros.
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
