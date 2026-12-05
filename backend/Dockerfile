FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY requirements-docker.txt ./
RUN pip install --no-cache-dir -r requirements-docker.txt \
    && useradd --uid 10001 --create-home appuser
COPY app ./app
COPY alembic ./alembic
COPY alembic.ini ./
COPY docker ./docker
RUN sed -i 's/\r$//' docker/start-api.sh \
    && mkdir -p almacenamiento \
    && chown -R appuser:appuser /app
USER appuser
EXPOSE 8000
CMD ["sh", "docker/start-api.sh"]
