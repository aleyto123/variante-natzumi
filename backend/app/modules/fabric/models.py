"""Modelos del módulo telas (fabric).

Alineado con docs/02-modelo-datos.md §4.
- `fabrics` = tipo de tela (catálogo de materiales).
- `fabric_rolls` = rollos físicos en stock (metros reales disponibles).
- `fabric_consumption` = metros requeridos por PRENDA (variante).

Base para que producción calcule materiales: consumo × unidades a fabricar.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Fabric(Base):
    __tablename__ = "fabrics"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(150), index=True)
    fabric_type: Mapped[str | None] = mapped_column(String(80), nullable=True)
    color: Mapped[str | None] = mapped_column(String(50), nullable=True)
    # Unidad base de medida. Por convención del negocio: metros.
    unit: Mapped[str] = mapped_column(String(20), default="metro", nullable=False)
    supplier: Mapped[str | None] = mapped_column(String(150), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    rolls: Mapped[list[FabricRoll]] = relationship(
        back_populates="fabric",
        cascade="all, delete-orphan",
    )


class FabricRoll(Base):
    __tablename__ = "fabric_rolls"
    __table_args__ = (
        CheckConstraint("length_meters > 0", name="fabric_roll_length_positive"),
        CheckConstraint(
            "remaining_meters >= 0", name="fabric_roll_remaining_non_negative"
        ),
        CheckConstraint(
            "remaining_meters <= length_meters",
            name="fabric_roll_remaining_le_length",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    fabric_id: Mapped[int] = mapped_column(
        ForeignKey("fabrics.id", ondelete="CASCADE"), index=True
    )
    code: Mapped[str] = mapped_column(String(60), unique=True, index=True)
    # Metros que traía el rollo al ingresar (inmutable).
    length_meters: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    # Metros actualmente disponibles del rollo.
    remaining_meters: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    cost_per_meter: Mapped[Decimal | None] = mapped_column(
        Numeric(12, 2), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    fabric: Mapped[Fabric] = relationship(back_populates="rolls")


class FabricConsumption(Base):
    """Metros de tela requeridos por unidad de una variante de prenda."""

    __tablename__ = "fabric_consumption"
    __table_args__ = (
        UniqueConstraint(
            "variant_id", "fabric_id", name="fabric_consumption_variant_fabric"
        ),
        CheckConstraint(
            "meters_per_unit > 0", name="fabric_consumption_meters_positive"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id", ondelete="CASCADE"), index=True
    )
    fabric_id: Mapped[int] = mapped_column(
        ForeignKey("fabrics.id", ondelete="RESTRICT"), index=True
    )
    meters_per_unit: Mapped[Decimal] = mapped_column(Numeric(8, 3), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
