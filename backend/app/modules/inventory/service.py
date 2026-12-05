"""Servicio de inventario: única fuente de verdad para mover stock.

Reglas de dominio (ver prompt maestro §8, §18, §38):
- El stock NUNCA se fija directo por el cliente.
- Todo cambio de stock pasa por `apply_movement`, en una transacción con
  LOCK de la fila de saldo (FOR UPDATE) para evitar carreras.
- Toda operación deja registro inmutable en `inventory_movements`.

Otros dominios (ventas, producción) DEBEN usar `apply_movement` en lugar de
tocar `Inventory.quantity` por su cuenta.
"""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.modules.catalog import repository as catalog_repo
from app.modules.inventory import repository as repo
from app.modules.inventory.models import Inventory, InventoryMovement
from app.modules.inventory.schemas import AdjustmentCreate

# Tipos de movimiento que RESTAN stock (delta negativo por naturaleza).
OUTBOUND_TYPES = ("OUT", "SALE")


def _get_or_create_balance_for_update(db: Session, variant_id: int) -> Inventory:
    """Obtiene el saldo con lock; si no existe, lo crea en 0.

    Nota: para variantes nuevas no hay fila que bloquear; el UNIQUE(variant_id)
    protege de duplicados concurrentes.
    """
    balance = repo.get_by_variant_for_update(db, variant_id)
    if balance is None:
        balance = repo.create_balance(db, variant_id, 0)
        db.flush()
    return balance


def apply_movement(
    db: Session,
    *,
    variant_id: int,
    movement_type: str,
    quantity: int,
    reference_type: str | None = None,
    reference_id: str | None = None,
    reason: str | None = None,
    user_id: int | None = None,
) -> InventoryMovement:
    """Aplica un movimiento de stock y devuelve el registro creado.

    `quantity` es la cantidad ABSOLUTA (positiva). El signo se decide según
    `movement_type`: los tipos OUTBOUND restan; el resto suma.

    Precondiciones:
    - La variante debe existir.
    - El saldo resultante no puede ser negativo.

    NO hace commit: el llamador es dueño de la transacción (permite agrupar
    varios movimientos, p. ej. una venta con varios ítems).
    """
    if movement_type not in ("IN", "OUT", "ADJUSTMENT", "SALE", "PRODUCTION", "RETURN"):
        raise ValidationError(f"Tipo de movimiento inválido: {movement_type}.")
    if quantity <= 0:
        raise ValidationError("La cantidad debe ser mayor que cero.")

    variant = catalog_repo.get_variant(db, variant_id)
    if variant is None:
        raise NotFoundError("La variante no existe.")

    balance = _get_or_create_balance_for_update(db, variant_id)

    delta = -quantity if movement_type in OUTBOUND_TYPES else quantity
    new_balance = balance.quantity + delta
    if new_balance < 0:
        raise ConflictError("No existe stock suficiente para completar la operación.")

    balance.quantity = new_balance

    return repo.add_movement(
        db,
        variant_id=variant_id,
        movement_type=movement_type,
        quantity=delta,
        balance_after=new_balance,
        reference_type=reference_type,
        reference_id=reference_id,
        reason=reason,
        user_id=user_id,
    )


def adjust(db: Session, data: AdjustmentCreate, user_id: int) -> InventoryMovement:
    """Ajuste manual auditado: fija el saldo a `new_quantity`.

    Calcula el delta respecto al saldo actual y registra ADJUSTMENT.
    Hace commit (operación completa de dominio).
    """
    # Validar la variante ANTES de crear el saldo: evita violar la FK y
    # garantiza un 404 correcto en lugar de un error 500.
    variant = catalog_repo.get_variant(db, data.variant_id)
    if variant is None:
        raise NotFoundError("La variante no existe.")

    try:
        balance = _get_or_create_balance_for_update(db, data.variant_id)
    except Exception:
        db.rollback()
        raise

    delta = data.new_quantity - balance.quantity
    if delta == 0:
        raise ValidationError("El nuevo saldo es igual al actual; nada que ajustar.")

    # ADJUSTMENT es el tipo de dominio. Para bajas, apply_movement necesita
    # tratar el delta como resta; usamos OUT y luego lo reetiquetamos.
    movement = apply_movement(
        db,
        variant_id=data.variant_id,
        movement_type="ADJUSTMENT" if delta > 0 else "OUT",
        quantity=abs(delta),
        reference_type="adjustment",
        reason=data.reason,
        user_id=user_id,
    )
    # Dejamos explícito el tipo ADJUSTMENT en el registro aunque sea una baja.
    if delta < 0:
        movement.movement_type = "ADJUSTMENT"

    db.commit()
    db.refresh(movement)
    return movement
