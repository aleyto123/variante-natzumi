import re
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Response
from pydantic import UUID4
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.modules.complaints.schemas import ComplaintCreate
from app.modules.complaints.service import ComplaintsUnavailable, register_complaint
from app.shared.responses import ok

router = APIRouter(tags=["complaints"])


def enabled_book(settings: Annotated[Settings, Depends(get_settings)]) -> Settings:
    code = settings.COMPLAINTS_BOOK_CODE.strip()
    name = settings.COMPLAINTS_PROVIDER_NAME.strip()
    ruc = settings.COMPLAINTS_PROVIDER_RUC.strip()
    address = settings.COMPLAINTS_PROVIDER_ADDRESS.strip()
    secret = settings.COMPLAINTS_IDEMPOTENCY_SECRET.get_secret_value()
    if (
        not settings.COMPLAINTS_ENABLED
        or not re.fullmatch(r"[A-Z0-9][A-Z0-9-]{0,23}", code)
        or not 2 <= len(name) <= 200
        or not re.fullmatch(r"[0-9]{11}", ruc)
        or not 5 <= len(address) <= 300
        or len(secret.encode()) < 32
        or secret != secret.strip()
    ):
        raise ComplaintsUnavailable()
    return settings


@router.post(
    "/complaints",
    status_code=201,
    responses={200: {"description": "Reintento de una hoja registrada"}},
)
def receive_complaint(
    data: ComplaintCreate,
    response: Response,
    key: Annotated[UUID4, Header(alias="Idempotency-Key")],
    settings: Annotated[Settings, Depends(enabled_book)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    try:
        result = register_complaint(
            db,
            key=key,
            data=data,
            book_code=settings.COMPLAINTS_BOOK_CODE.strip(),
            provider={
                "name": settings.COMPLAINTS_PROVIDER_NAME.strip(),
                "ruc": settings.COMPLAINTS_PROVIDER_RUC.strip(),
                "address": settings.COMPLAINTS_PROVIDER_ADDRESS.strip(),
            },
            secret=settings.COMPLAINTS_IDEMPOTENCY_SECRET.get_secret_value().encode(),
        )
    except SQLAlchemyError:
        # Los errores del driver pueden incluir parámetros de la hoja.
        raise ComplaintsUnavailable() from None

    response.status_code = 201 if result.created else 200
    response.headers["Cache-Control"] = "no-store"
    return ok(
        {
            "case_number": result.case_number,
            "submitted_at": result.submitted_at,
            "receipt_email_status": result.receipt_email_status,
        }
    )
