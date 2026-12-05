"""Proveedores, cotizaciones, compras, corte y trazabilidad de confecciones."""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Supplier(Base):
    __tablename__ = "suppliers"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(150), unique=True)
    phone: Mapped[str] = mapped_column(String(40), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class FabricQuote(Base):
    __tablename__ = "fabric_quotes"
    __table_args__ = (
        CheckConstraint("meters > 0 AND price_per_meter > 0", name="quote_positive"),
        CheckConstraint(
            "status IN ('OPEN','PURCHASED','RECEIVED','CANCELLED')", name="quote_status"
        ),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    production_order_id: Mapped[int] = mapped_column(ForeignKey("production_orders.id"), index=True)
    supplier_id: Mapped[int] = mapped_column(ForeignKey("suppliers.id"))
    fabric_id: Mapped[int] = mapped_column(ForeignKey("fabrics.id"))
    meters: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    price_per_meter: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    status: Mapped[str] = mapped_column(String(20), default="OPEN")
    notes: Mapped[str] = mapped_column(Text, default="")
    received_roll_id: Mapped[int | None] = mapped_column(ForeignKey("fabric_rolls.id"), unique=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class FabricCut(Base):
    __tablename__ = "fabric_cuts"
    __table_args__ = (
        CheckConstraint(
            "net_meters > 0 AND waste_meters >= 0 AND remnant_meters >= 0", name="cut_nonnegative"
        ),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    production_order_id: Mapped[int] = mapped_column(ForeignKey("production_orders.id"), index=True)
    roll_id: Mapped[int] = mapped_column(ForeignKey("fabric_rolls.id"))
    net_meters: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    waste_meters: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=0)
    remnant_meters: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=0)
    remnant_roll_id: Mapped[int | None] = mapped_column(ForeignKey("fabric_rolls.id"), unique=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ProductionEvent(Base):
    __tablename__ = "production_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    production_order_id: Mapped[int] = mapped_column(ForeignKey("production_orders.id"), index=True)
    stage: Mapped[str] = mapped_column(String(30))
    note: Mapped[str] = mapped_column(Text, default="")
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
