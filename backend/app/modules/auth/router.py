"""Endpoints del módulo auth (/api/v1/auth)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.modules.auth import service
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.schemas import (
    CurrentUser,
    LoginRequest,
    RefreshRequest,
)
from app.shared.responses import ok

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> dict:
    tokens = service.login(db, payload.email, payload.password)
    return ok(tokens.model_dump())


@router.post("/refresh")
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)) -> dict:
    tokens = service.refresh(db, payload.refresh_token)
    return ok(tokens.model_dump())


@router.post("/logout")
def logout(payload: RefreshRequest, db: Session = Depends(get_db)) -> dict:
    service.logout(db, payload.refresh_token)
    return ok({"logged_out": True})


@router.get("/me")
def me(user: CurrentUser = Depends(get_current_user)) -> dict:
    return ok(user.model_dump())
