"""Base declarativa de SQLAlchemy con convenciones de nombres.

Las convenciones garantizan nombres estables de constraints/índices,
lo que hace que las migraciones de Alembic sean predecibles y revisables.
"""

from __future__ import annotations

from sqlalchemy import MetaData
from sqlalchemy.orm import DeclarativeBase

# Convenciones de naming para constraints e índices (recomendación SQLAlchemy/Alembic).
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    """Clase base declarativa para todos los modelos."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)
