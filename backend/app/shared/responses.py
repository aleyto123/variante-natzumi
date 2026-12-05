"""Helpers de respuesta con formato consistente.

Éxito:  { "data": ..., "meta": ... }   (ver docs/03-api.md)
Mantener un único punto de construcción evita divergencias entre endpoints.
"""

from __future__ import annotations

from typing import Any


def ok(data: Any = None, meta: dict[str, Any] | None = None) -> dict[str, Any]:
    """Construye el envelope de éxito: {data, meta}."""
    return {"data": data, "meta": meta or {}}


def paginated(
    items: list[Any],
    *,
    page: int,
    page_size: int,
    total_items: int,
) -> dict[str, Any]:
    """Envelope de listado paginado.

    page: página actual (1-based).
    page_size: tamaño de página.
    total_items: total de registros que cumplen el filtro.
    """
    total_pages = (total_items + page_size - 1) // page_size if page_size > 0 else 0
    return {
        "data": items,
        "meta": {
            "page": page,
            "page_size": page_size,
            "total_items": total_items,
            "total_pages": total_pages,
        },
    }
