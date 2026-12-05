"""Modelos de producción.

Alineado con docs/02-modelo-datos.md §5.
Una orden produce UNA variante en una cantidad dada. Los materiales (telas)
se derivan del consumo de la variante (fabric_consumption) y se congelan
en `production_order_materials` al crear la orden (snapshot de planificación).

Ciclo de estados (docs/03-api.md §5):
    PLANNED -> IN_PROGRESS -> COMPLETED
    PLANNED/IN_PROGRESS -> CANCELLED
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

PRODUCTION_STATUSES = ("PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED")


class ProductionOrder(Base):
    __tablename__ = "production_orders"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="production_orders_quantity_positive"),
        CheckConstraint(
            "status IN ('PLANNED','IN_PROGRESS','COMPLETED','CANCELLED')",
            name="production_orders_status_valid",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id", ondelete="RESTRICT"), index=True
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="PLANNED", nullable=False, index=True
    )
    workflow_stage: Mapped[str | None] = mapped_column(String(30), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    materials: Mapped[list[ProductionOrderMaterial]] = relationship(
        back_populates="order",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class ProductionOrderMaterial(Base):
    """Tela requerida por una orden (snapshot al crear la orden)."""

    __tablename__ = "production_order_materials"
    __table_args__ = (
        CheckConstraint(
            "required_meters > 0", name="production_material_required_positive"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("production_orders.id", ondelete="CASCADE"), index=True
    )
    fabric_id: Mapped[int] = mapped_column(
        ForeignKey("fabrics.id", ondelete="RESTRICT"), index=True
    )
    # Metros totales requeridos = meters_per_unit * order.quantity.
    required_meters: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    # Costo estimado (puede ser NULL si no se conoce el costo del rollo).
    estimated_cost: Mapped[Decimal | None] = mapped_column(
        Numeric(14, 2), nullable=True
    )

    order: Mapped[ProductionOrder] = relationship(back_populates="materials")
