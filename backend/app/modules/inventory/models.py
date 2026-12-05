"""Modelos de inventario (unitario, por variante).

Alineado con docs/02-modelo-datos.md §3.
- `inventory` = saldo actual (1 fila por variante).
- `inventory_movements` = historial inmutable (trazabilidad).

Decisión clave: el stock pertenece a la VARIANTE (no al producto).
El saldo NUNCA se edita directamente: se ajusta vía movimientos de dominio.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

# Tipos de movimiento permitidos.
MOVEMENT_TYPES = ("IN", "OUT", "ADJUSTMENT", "SALE", "PRODUCTION", "RETURN")


class Inventory(Base):
    __tablename__ = "inventory"
    __table_args__ = (
        UniqueConstraint("variant_id", name="inventory_variant"),
        CheckConstraint("quantity >= 0", name="inventory_quantity_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id", ondelete="CASCADE"), index=True
    )
    quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class InventoryMovement(Base):
    __tablename__ = "inventory_movements"
    __table_args__ = (
        CheckConstraint(
            "movement_type IN "
            "('IN','OUT','ADJUSTMENT','SALE','PRODUCTION','RETURN')",
            name="inventory_movements_type_valid",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id", ondelete="CASCADE"), index=True
    )
    movement_type: Mapped[str] = mapped_column(String(20), index=True)
    # Cantidad con signo: positiva suma, negativa resta.
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    # Saldo resultante tras aplicar el movimiento (para auditoría rápida).
    balance_after: Mapped[int] = mapped_column(Integer, nullable=False)
    reference_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    reference_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
