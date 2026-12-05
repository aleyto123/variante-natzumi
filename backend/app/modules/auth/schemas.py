"""Schemas (Pydantic v2) del módulo auth."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, computed_field, field_validator


class LoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=72)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int  # segundos


class RefreshRequest(BaseModel):
    refresh_token: str


class RoleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    code: str
    name: str


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: EmailStr
    full_name: str
    is_active: bool


class CurrentUser(BaseModel):
    """Usuario con permisos efectivos (para /auth/me y dependencias RBAC)."""

    id: int
    username: str | None = None
    email: str
    full_name: str
    roles: list[str]
    permissions: list[str]
    avatar_id: int | None = None

    @computed_field
    @property
    def can_access_warehouse(self) -> bool:
        warehouse_roles = {"DUENO", "ADMIN", "OPERADOR", "PRODUCCION", "INVENTARIO"}
        return "inventory:read" in self.permissions and (
            "VENDEDOR" not in self.roles or bool(warehouse_roles.intersection(self.roles))
        )


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    phone: str = Field(min_length=7, max_length=40)
    address: str = Field(default="", max_length=300)

    @field_validator("password")
    @classmethod
    def password_bytes(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("La contraseña excede 72 bytes.")
        return value


class StaffCreate(RegisterRequest):
    username: str = Field(min_length=3, max_length=100)
    role: Literal["VENDEDOR", "OPERADOR"]
    phone: str = Field(default="", max_length=40)


class StaffUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    is_active: bool | None = None
    role: Literal["VENDEDOR", "OPERADOR"] | None = None


class AvatarUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    avatar_id: int = Field(strict=True, ge=1, le=10)


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    full_name: str = Field(min_length=2, max_length=150)
    phone: str = Field(min_length=7, max_length=40)
    address: str = Field(max_length=300)


class PasswordChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    current_password: str = Field(min_length=1, max_length=72)
    password: str = Field(min_length=8, max_length=72)

    @field_validator("password")
    @classmethod
    def validate_bytes(cls, value: str) -> str:
        return RegisterRequest.password_bytes(value)
