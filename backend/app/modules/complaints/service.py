from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from hmac import compare_digest, digest
from json import dumps
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, DomainError
from app.modules.complaints.models import (
    Complaint,
    ComplaintBook,
    ComplaintEvent,
    ComplaintNotification,
)
from app.modules.complaints.schemas import ComplaintCreate

FORM_VERSION = "101-2022-PCM"


class ComplaintsUnavailable(DomainError):
    code = "COMPLAINTS_UNAVAILABLE"
    http_status = 503
    default_message = "El registro de reclamaciones no está disponible en este momento."


@dataclass(frozen=True)
class ComplaintRegistration:
    case_number: str
    submitted_at: datetime
    receipt_email_status: str
    created: bool


def _registration(db: Session, complaint: Complaint, *, created: bool) -> ComplaintRegistration:
    notification_status = db.scalar(
        select(ComplaintNotification.status).where(
            ComplaintNotification.complaint_id == complaint.id,
            ComplaintNotification.kind == "RECEIPT",
        )
    )
    submitted_at = complaint.submitted_at
    if submitted_at.tzinfo is None:
        submitted_at = submitted_at.replace(tzinfo=timezone.utc)
    return ComplaintRegistration(
        case_number=complaint.case_number,
        submitted_at=submitted_at.astimezone(timezone.utc),
        receipt_email_status=notification_status or "NO_EMAIL",
        created=created,
    )


def register_complaint(
    db: Session,
    *,
    key: UUID,
    data: ComplaintCreate,
    book_code: str,
    provider: dict[str, str],
    secret: bytes,
) -> ComplaintRegistration:
    submission = data.model_dump(mode="json")
    if data.subject is not None and data.subject.amount is not None:
        submission["subject"]["amount"] = format(data.subject.amount, ".2f")
    canonical = dumps(submission, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    request_digest = digest(secret, canonical.encode(), sha256).hex()

    for attempt in range(2):
        try:
            book = db.scalar(
                select(ComplaintBook).where(ComplaintBook.code == book_code).with_for_update()
            )
            existing = db.scalar(select(Complaint).where(Complaint.idempotency_key == key))
            if existing is not None:
                if not compare_digest(existing.request_digest, request_digest):
                    raise ConflictError("La clave ya se usó para una reclamación con otros datos.")
                return _registration(db, existing, created=False)

            if book is None:
                book = ComplaintBook(code=book_code, last_number=0)
                db.add(book)
                db.flush()

            book.last_number += 1
            now = datetime.now(timezone.utc)
            # El año de la hoja corresponde a la fecha local del Libro en Perú (UTC−05:00).
            local_year = (now - timedelta(hours=5)).year
            complaint = Complaint(
                id=uuid4(),
                book_code=book.code,
                number=book.last_number,
                case_number=f"{book.code}-{book.last_number:09d}-{local_year}",
                idempotency_key=key,
                request_digest=request_digest,
                submitted_at=now,
                kind=data.kind,
                form_version=FORM_VERSION,
                submission=submission,
                provider=provider,
            )
            db.add(complaint)
            db.flush()
            db.add(
                ComplaintEvent(
                    id=uuid4(), complaint_id=complaint.id, kind="RECEIVED", created_at=now
                )
            )
            if data.consumer.email:
                db.add(
                    ComplaintNotification(
                        id=uuid4(),
                        complaint_id=complaint.id,
                        kind="RECEIPT",
                        next_attempt_at=now,
                    )
                )
            db.flush()
            result = _registration(db, complaint, created=True)
            db.commit()
            return result
        except IntegrityError:
            db.rollback()
            if attempt == 1:
                raise
            # Otra transacción pudo inicializar la serie o registrar la misma clave.
    raise AssertionError("El registro debe finalizar con un resultado o una excepción.")
