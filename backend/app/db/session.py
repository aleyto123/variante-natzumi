"""Engine, sesión y dependencia transaccional de base de datos.

El backend es el ÚNICO que se conecta a PostgreSQL (ver prompt maestro §5).
La dependencia `get_db` entrega una sesión por request y garantiza
commit/rollback automático: el service es dueño de la unidad de trabajo.
"""

from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

_settings = get_settings()

engine = create_engine(
    _settings.DATABASE_URL,
    pool_size=_settings.DATABASE_POOL_SIZE,
    max_overflow=_settings.DATABASE_MAX_OVERFLOW,
    pool_pre_ping=True,
    future=True,
)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
    class_=Session,
)


def get_db() -> Generator[Session, None, None]:
    """Dependencia FastAPI: entrega una sesión y asegura cierre/rollback.

    Nota de transacciones (§18):
    - El commit explícito lo realiza la capa `service` tras completar la
      operación de dominio.
    - Si una excepción escapa, hacemos rollback para no dejar datos parciales.
    """
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
