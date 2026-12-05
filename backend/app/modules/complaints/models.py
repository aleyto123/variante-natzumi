from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    JSON,
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ComplaintBook(Base):
    __tablename__ = "complaint_books"
    __table_args__ = (CheckConstraint("last_number >= 0", name="nonnegative_counter"),)

    code: Mapped[str] = mapped_column(String(24), primary_key=True)
    last_number: Mapped[int] = mapped_column(BigInteger, server_default="0")


class Complaint(Base):
    __tablename__ = "complaints"
    __table_args__ = (
        UniqueConstraint("book_code", "number", name="uq_complaints_book_number"),
        CheckConstraint("number > 0", name="positive_number"),
        CheckConstraint("kind IN ('RECLAMO','QUEJA')", name="kind"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    book_code: Mapped[str] = mapped_column(String(24), ForeignKey("complaint_books.code"))
    number: Mapped[int] = mapped_column(BigInteger)
    case_number: Mapped[str] = mapped_column(String(64), unique=True)
    idempotency_key: Mapped[UUID] = mapped_column(Uuid, unique=True)
    request_digest: Mapped[str] = mapped_column(String(64))
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    kind: Mapped[str | None] = mapped_column(String(8))
    status: Mapped[str] = mapped_column(String(32), server_default="RECIBIDO")
    form_version: Mapped[str] = mapped_column(String(24))
    submission: Mapped[dict] = mapped_column(JSON)
    provider: Mapped[dict] = mapped_column(JSON)


class ComplaintEvent(Base):
    __tablename__ = "complaint_events"

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    complaint_id: Mapped[UUID] = mapped_column(ForeignKey("complaints.id"), index=True)
    kind: Mapped[str] = mapped_column(String(32))
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ComplaintNotification(Base):
    __tablename__ = "complaint_notifications"
    __table_args__ = (
        UniqueConstraint("complaint_id", "kind", name="uq_complaint_notifications_case_kind"),
        CheckConstraint("attempts >= 0", name="nonnegative_attempts"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    complaint_id: Mapped[UUID] = mapped_column(ForeignKey("complaints.id"))
    kind: Mapped[str] = mapped_column(String(32))
    status: Mapped[str] = mapped_column(String(24), server_default="PENDING")
    attempts: Mapped[int] = mapped_column(server_default="0")
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
