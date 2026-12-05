"""Errores de dominio y manejadores globales.

Formato de error consistente (ver docs/03-api.md):
    { "error": { "code": "...", "message": "..." } }

Nunca se exponen stack traces, SQL ni detalles internos al cliente.
"""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)

# 422 en FastAPI/Starlette: usar el nombre no deprecado cuando exista.
HTTP_422_UNPROCESSABLE = getattr(
    status, "HTTP_422_UNPROCESSABLE_CONTENT", status.HTTP_422_UNPROCESSABLE_ENTITY
)


class DomainError(Exception):
    """Excepción base de errores de dominio.

    Cada subclase define un `code` (estable, para el frontend) y un
    `http_status`. El `message` es legible y no revela información sensible.
    """

    code: str = "DOMAIN_ERROR"
    http_status: int = status.HTTP_400_BAD_REQUEST
    default_message: str = "Ocurrió un error en la operación."

    def __init__(self, message: str | None = None) -> None:
        self.message = message or self.default_message
        super().__init__(self.message)


class NotFoundError(DomainError):
    code = "NOT_FOUND"
    http_status = status.HTTP_404_NOT_FOUND
    default_message = "El recurso solicitado no existe."


class ConflictError(DomainError):
    code = "CONFLICT"
    http_status = status.HTTP_409_CONFLICT
    default_message = "La operación entra en conflicto con el estado actual."


class AuthenticationError(DomainError):
    code = "UNAUTHORIZED"
    http_status = status.HTTP_401_UNAUTHORIZED
    default_message = "No autenticado."


class PermissionDeniedError(DomainError):
    code = "FORBIDDEN"
    http_status = status.HTTP_403_FORBIDDEN
    default_message = "No tiene permisos para realizar esta operación."


class ValidationError(DomainError):
    code = "VALIDATION_ERROR"
    http_status = HTTP_422_UNPROCESSABLE
    default_message = "Datos inválidos."


def _error_payload(code: str, message: str) -> dict[str, dict[str, str]]:
    return {"error": {"code": code, "message": message}}


def register_exception_handlers(app: FastAPI) -> None:
    """Registra handlers para respuestas de error consistentes."""

    @app.exception_handler(DomainError)
    async def _domain_error_handler(_: Request, exc: DomainError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.http_status,
            content=_error_payload(exc.code, exc.message),
        )

    @app.exception_handler(RequestValidationError)
    async def _validation_handler(
        _: Request, exc: RequestValidationError
    ) -> JSONResponse:
        # No exponemos la estructura interna de Pydantic cruda al cliente.
        return JSONResponse(
            status_code=HTTP_422_UNPROCESSABLE,
            content=_error_payload(
                "VALIDATION_ERROR", "La solicitud contiene datos inválidos."
            ),
        )

    @app.exception_handler(StarletteHTTPException)
    async def _http_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = _HTTP_CODE_MAP.get(exc.status_code, "HTTP_ERROR")
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_payload(code, str(exc.detail)),
        )

    @app.exception_handler(Exception)
    async def _unhandled_handler(_: Request, exc: Exception) -> JSONResponse:
        # Logueamos internamente, pero NUNCA exponemos detalles al cliente.
        logger.exception("Unhandled error: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=_error_payload(
                "INTERNAL_ERROR", "Ocurrió un error interno del servidor."
            ),
        )


_HTTP_CODE_MAP: dict[int, str] = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    409: "CONFLICT",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMITED",
    500: "INTERNAL_ERROR",
}
