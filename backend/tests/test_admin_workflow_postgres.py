"""Integración real en un esquema transaccional aislado de PostgreSQL.

LKM_INTEGRATION_DATABASE_URL habilita estas pruebas. Nunca toca tablas públicas.
"""

import os
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db import registry  # noqa: F401
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.modules.auth.models import Role, User
from app.modules.auth.seed import seed_permissions_and_roles


@pytest.fixture
def system():
    url = os.environ.get("LKM_INTEGRATION_DATABASE_URL")
    if not url:
        pytest.skip("Requiere PostgreSQL de integración")
    engine = create_engine(url)
    with engine.connect() as connection:
        transaction = connection.begin()
        schema = "test_admin_" + uuid.uuid4().hex
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
        connection.execute(text(f'SET LOCAL search_path TO "{schema}"'))
        Base.metadata.create_all(connection)
        with Session(
            bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False
        ) as db:
            seed_permissions_and_roles(db)
            owner = User(
                username="dueno",
                email="owner@example.com",
                full_name="Dueño",
                password_hash=hash_password("123"),
            )
            owner.roles = [db.scalar(select(Role).where(Role.code == "DUENO"))]
            db.add(owner)
            db.commit()

        def override():
            with Session(
                bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False
            ) as session:
                try:
                    yield session
                except Exception:
                    session.rollback()
                    raise

        app.dependency_overrides[get_db] = override
        try:
            with TestClient(app) as client:
                yield client
        finally:
            app.dependency_overrides.clear()
            transaction.rollback()
    engine.dispose()


def login(client, name, password):
    r = client.post("/api/v1/auth/login", json={"email": name, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["data"]["access_token"]}


def post(client, path, data, headers):
    r = client.post("/api/v1" + path, json=data, headers=headers)
    assert r.status_code in (200, 201), r.text
    return r.json()["data"]


def test_accounts_permissions_and_deactivation(system):
    c = system
    owner = login(c, "Dueño", "123")
    for role, username in [("VENDEDOR", "ventas"), ("OPERADOR", "logistica")]:
        staff = post(
            c,
            "/staff",
            {
                "username": username,
                "email": f"{username}@example.com",
                "full_name": username,
                "password": "Password123",
                "role": role,
            },
            owner,
        )
        token = login(c, username, "Password123")
        assert c.get("/api/v1/staff", headers=token).status_code == 403
        assert c.get("/api/v1/reports/overview", headers=token).status_code == 403
        assert (
            c.patch(
                f"/api/v1/staff/{staff['id']}", json={"is_active": False}, headers=owner
            ).status_code
            == 200
        )
        assert c.get("/api/v1/operations/variants", headers=token).status_code == 401
    data = {
        "email": "client@example.com",
        "full_name": "Cliente",
        "password": "Password123",
        "phone": "999999999",
        "address": "Lima",
    }
    assert c.post("/api/v1/auth/register", json={**data, "role": "DUENO"}).status_code == 422
    post(c, "/auth/register", data, {})
    customer = login(c, data["email"], data["password"])
    assert c.get("/api/v1/staff", headers=customer).status_code == 403
    assert c.get("/api/v1/account/orders", headers=customer).json()["data"] == []


def test_password_change(system):
    c = system
    h = login(c, "Dueño", "123")
    assert (
        c.post(
            "/api/v1/account/password",
            headers=h,
            json={"current_password": "wrong", "password": "NewPassword123"},
        ).status_code
        == 403
    )
    post(c, "/account/password", {"current_password": "123", "password": "NewPassword123"}, h)
    assert (
        c.post("/api/v1/auth/login", json={"email": "Dueño", "password": "123"}).status_code == 401
    )
    login(c, "Dueño", "NewPassword123")


def test_production_procurement_cut_sale_and_customer_history(system):
    c = system
    h = login(c, "Dueño", "123")
    product = post(c, "/products", {"sku": "shirt", "name": "Polo"}, h)
    variant = post(
        c,
        f"/products/{product['id']}/variants",
        {"sku": "SHIRT-4", "size": "4", "color": "Rosa"},
        h,
    )
    fabric = post(c, "/fabrics", {"code": "ALG", "name": "Algodón"}, h)
    post(
        c,
        "/consumption",
        {"variant_id": variant["id"], "fabric_id": fabric["id"], "meters_per_unit": "1"},
        h,
    )
    batch = post(c, "/production-orders", {"variant_id": variant["id"], "quantity": 3}, h)
    supplier = post(c, "/suppliers", {"name": "Proveedor"}, h)
    quote = post(
        c,
        "/fabric-quotes",
        {
            "production_order_id": batch["id"],
            "supplier_id": supplier["id"],
            "fabric_id": fabric["id"],
            "meters": "6",
            "price_per_meter": "10",
        },
        h,
    )
    post(c, f"/fabric-quotes/{quote['id']}/purchase", {}, h)
    received = post(c, f"/fabric-quotes/{quote['id']}/receive", {}, h)
    assert c.post(f"/api/v1/fabric-quotes/{quote['id']}/receive", headers=h).status_code == 409
    post(c, f"/production-orders/{batch['id']}/advance", {"note": "Disponible"}, h)
    cut = {
        "production_order_id": batch["id"],
        "roll_id": received["received_roll_id"],
        "net_meters": "3",
        "waste_meters": "1",
        "remnant_meters": "1",
    }
    post(c, "/fabric-cuts", cut, h)
    assert c.post("/api/v1/fabric-cuts", json=cut, headers=h).status_code == 409
    for _ in range(4):
        post(c, f"/production-orders/{batch['id']}/advance", {"note": "Verificado"}, h)
    post(c, f"/production-orders/{batch['id']}/complete", {}, h)
    assert c.post(f"/api/v1/production-orders/{batch['id']}/complete", headers=h).status_code == 409
    price_list = post(c, "/price-lists", {"code": "MINORISTA", "name": "Minorista"}, h)
    assert (
        c.put(
            f"/api/v1/variants/{variant['id']}/prices/{price_list['id']}",
            json={"price": "30"},
            headers=h,
        ).status_code
        == 200
    )
    post(
        c,
        "/auth/register",
        {
            "email": "buyer@example.com",
            "full_name": "Comprador",
            "password": "Password123",
            "phone": "999999999",
            "address": "Lima",
        },
        {},
    )
    customer = login(c, "buyer@example.com", "Password123")
    request = {
        "request_id": str(uuid.uuid4()),
        "items": [{"product_code": "shirt", "size": "4", "color": "Rosa", "quantity": 2}],
    }
    order = post(c, "/shop/checkout", request, customer)
    assert post(c, "/shop/checkout", request, customer)["id"] == order["id"]
    assert order["total"] == "60.00"
    post(c, f"/orders/{order['id']}/confirm", {}, h)
    assert c.post(f"/api/v1/orders/{order['id']}/confirm", headers=h).status_code == 409
    detail = c.get(f"/api/v1/orders/{order['id']}", headers=h).json()["data"]
    assert (detail["delivery_name"], detail["delivery_phone"], detail["delivery_address"]) == (
        "Comprador", "999999999", "Lima"
    )
    for removed in (
        f"/orders/{order['id']}/shipping",
        f"/account/orders/{order['id']}/shipping",
    ):
        assert c.get("/api/v1" + removed, headers=h).status_code == 404
    assert c.post(
        f"/api/v1/orders/{order['id']}/dispatch", json={"tracking": "GUIA-123"}, headers=h
    ).status_code == 404
    completed = post(c, f"/orders/{order['id']}/complete", {}, h)
    assert completed["status"] == "COMPLETED"
    assert c.post(f"/api/v1/orders/{order['id']}/complete", headers=h).status_code == 409
    history = c.get("/api/v1/account/orders", headers=customer).json()["data"]
    assert len(history) == 1 and history[0]["status"] == "COMPLETED"
    assert "shipping" not in history[0] and "tracking" not in history[0]
    assert "dispatch_status" not in history[0]
    assert history[0]["delivery_address"] == "Lima"
    profile = c.get("/api/v1/auth/me", headers=h).json()["data"]
    assert "orders:dispatch" not in profile["permissions"]
    # Cancelar una venta confirmada revierte el stock una sola vez.
    another = post(c, "/shop/checkout", {
        **request, "request_id": str(uuid.uuid4()),
        "items": [{**request["items"][0], "quantity": 1}],
    }, customer)
    post(c, f"/orders/{another['id']}/confirm", {}, h)
    cancelled = post(c, f"/orders/{another['id']}/cancel", {"reason": "Prueba de devolución"}, h)
    assert cancelled["status"] == "CANCELLED"
    assert c.post(
        f"/api/v1/orders/{another['id']}/cancel", json={"reason": "Repetida"}, headers=h
    ).status_code == 409
    report = c.get("/api/v1/reports/overview", headers=h).json()["data"]
    assert report["stock_units"] == 1 and report["sales_count"] == 1
    assert float(report["waste_meters"]) == 1 and float(report["remnant_meters"]) == 1
