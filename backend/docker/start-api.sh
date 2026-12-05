#!/bin/sh
set -eu

python - <<'PY'
import time
from sqlalchemy import text
from app.db.session import engine

for attempt in range(60):
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        break
    except Exception:
        if attempt == 59:
            raise RuntimeError("PostgreSQL no estuvo disponible al iniciar la API.") from None
        time.sleep(1)
PY

alembic upgrade head
python -m app.modules.auth.seed
exec python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --no-access-log
