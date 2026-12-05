"""Configuración central de la aplicación.

Lee variables de entorno mediante pydantic-settings.
NUNCA incluye secretos hardcodeados: los valores sensibles llegan por .env.
"""

from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Lee la configuración de la aplicación desde el entorno."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        env_prefix="LKM_",
        case_sensitive=True,
        extra="ignore",
    )

    # --- Aplicación ---
    APP_NAME: str = "Línea Kids Matías API"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"
    MEDIA_ROOT: Path = Path(__file__).resolve().parents[2] / "almacenamiento"

    # --- Asistente de tienda ---
    DEEPSEEK_API_KEY: SecretStr = SecretStr("")

    # --- Base de datos ---
    DATABASE_URL: str = Field(min_length=1)
    DATABASE_POOL_SIZE: int = 5
    DATABASE_MAX_OVERFLOW: int = 10

    # --- Seguridad / JWT ---
    JWT_SECRET: str = Field(min_length=1)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # --- CORS ---
    # NoDecode: evita que pydantic-settings intente parsear la var como JSON;
    # el validador de abajo acepta "a,b,c" o una lista.
    CORS_ORIGINS: Annotated[list[str], NoDecode] = ["http://localhost:3000"]

    # --- Rate limiting ---
    RATE_LIMIT_REQUESTS: int = 100
    RATE_LIMIT_WINDOW_SECONDS: int = 60

    # --- Libro de Reclamaciones ---
    COMPLAINTS_ENABLED: bool = False
    COMPLAINTS_BOOK_CODE: str = ""
    COMPLAINTS_PROVIDER_NAME: str = ""
    COMPLAINTS_PROVIDER_RUC: str = ""
    COMPLAINTS_PROVIDER_ADDRESS: str = ""
    COMPLAINTS_IDEMPOTENCY_SECRET: SecretStr = SecretStr("")

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _split_cors(cls, value: object) -> object:
        """Permite CORS_ORIGINS como string separado por comas o como lista."""
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    """Devuelve settings cacheados (una sola instancia por proceso)."""
    return Settings()
