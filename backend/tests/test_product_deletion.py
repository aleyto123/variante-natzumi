"""Eliminación por el dueño, con PostgreSQL y archivos temporales aislados."""
# ruff: noqa: F811

import pytest

from app.core.config import get_settings
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.schemas import CurrentUser
from app.modules.catalog import storage
from tests.test_admin_workflow_postgres import login, post, system  # noqa: F401
from tests.test_product_media_labels import catalog_system, png, product  # noqa: F401


def prepare(client, headers, sku="eliminable"):
    item = product(client, headers, sku)
    variant = client.get(f"/api/v1/products/{item['id']}/variants").json()["data"][0]
    post(
        client,
        "/inventory/adjustments",
        {
            "variant_id": variant["id"],
            "new_quantity": 20,
            "reason": "Ingreso de prueba",
        },
        headers,
    )
    prices = post(client, "/price-lists", {"code": "MINORISTA", "name": "Minorista"}, headers)
    assert (
        client.put(
            f"/api/v1/variants/{variant['id']}/prices/{prices['id']}",
            json={"price": "29.90"},
            headers=headers,
        ).status_code
        == 200
    )
    photo = client.post(
        f"/api/v1/products/{item['id']}/images/upload",
        headers=headers,
        files={"file": ("foto.png", png(), "image/png")},
    ).json()["data"]
    return item, variant, photo


def test_owner_removes_unused_product_and_its_catalog_data(catalog_system, tmp_path):
    client = catalog_system
    owner = login(client, "dueno", "123")
    item, variant, photo = prepare(client, owner)
    other = product(client, owner, "conservar")
    response = client.delete(f"/api/v1/products/{item['id']}", headers=owner)
    assert response.status_code == 200, response.text
    assert response.json()["data"]["deleted"] is True
    assert client.get(f"/api/v1/products/{item['id']}").status_code == 404
    assert client.delete(f"/api/v1/products/{item['id']}", headers=owner).status_code == 404
    assert client.get(photo["url"]).status_code == 404
    assert not list(tmp_path.glob("products/*.webp"))
    assert client.get(f"/api/v1/products/{other['id']}").status_code == 200
    assert all(
        row["id"] != variant["id"]
        for row in client.get("/api/v1/operations/variants", headers=owner).json()["data"]
    )
    labels = client.get("/api/v1/labels/pending", headers=owner).json()
    assert labels["meta"]["total_codes"] == 1
    assert labels["meta"]["total_items"] == 1
    assert client.get("/api/v1/inventory", headers=owner).json()["data"] == []
    assert client.get("/api/v1/inventory/movements", headers=owner).json()["data"] == []
    assert (
        client.get(f"/api/v1/prices?variant_id={variant['id']}", headers=owner).json()["data"] == []
    )
    assert any(
        event["action"] == "product.delete"
        for event in client.get("/api/v1/audit", headers=owner).json()["data"]
    )


@pytest.mark.parametrize("status", ["DRAFT", "CONFIRMED", "CANCELLED"])
def test_order_history_blocks_deletion_without_losing_stock_or_photos(catalog_system, status):
    client = catalog_system
    owner = login(client, "dueno", "123")
    item, variant, photo = prepare(client, owner)
    order = post(
        client,
        "/operations/sale-draft",
        {
            "items": [
                {"variant_id": variant["id"], "quantity": 2},
            ]
        },
        owner,
    )
    if status != "DRAFT":
        post(client, f"/orders/{order['id']}/confirm", {}, owner)
    if status == "CANCELLED":
        post(client, f"/orders/{order['id']}/cancel", {"reason": "Prueba cancelada"}, owner)
    before = client.get(f"/api/v1/inventory/{variant['id']}", headers=owner).json()["data"]
    response = client.delete(f"/api/v1/products/{item['id']}", headers=owner)
    assert response.status_code == 409
    assert "historial" in response.json()["error"]["message"]
    assert client.get(f"/api/v1/products/{item['id']}").status_code == 200
    assert client.get(photo["url"]).status_code == 200
    assert client.get(f"/api/v1/inventory/{variant['id']}", headers=owner).json()["data"] == before
    saved_order = client.get(f"/api/v1/orders/{order['id']}", headers=owner).json()["data"]
    assert saved_order["status"] == status


def test_production_history_and_non_owner_access_are_preserved(catalog_system):
    client = catalog_system
    owner = login(client, "dueno", "123")
    item = product(client, owner, "confeccion")
    variant = client.get(f"/api/v1/products/{item['id']}/variants").json()["data"][0]
    fabric = post(client, "/fabrics", {"code": "TELA", "name": "Algodón"}, owner)
    post(
        client,
        "/consumption",
        {"variant_id": variant["id"], "fabric_id": fabric["id"], "meters_per_unit": "1"},
        owner,
    )
    batch = post(client, "/production-orders", {"variant_id": variant["id"], "quantity": 2}, owner)
    assert client.delete(f"/api/v1/products/{item['id']}", headers=owner).status_code == 409
    assert client.get(f"/api/v1/production-orders/{batch['id']}", headers=owner).status_code == 200
    assert client.delete(f"/api/v1/products/{item['id']}").status_code == 401
    for role in ["VENDEDOR", "OPERADOR"]:
        post(
            client,
            "/staff",
            {
                "username": role.lower(),
                "email": role.lower() + "@example.com",
                "full_name": role,
                "password": "Password123",
                "role": role,
            },
            owner,
        )
        staff = login(client, role.lower(), "Password123")
        assert client.delete(f"/api/v1/products/{item['id']}", headers=staff).status_code == 403
    # Tener permiso de edición del catálogo no otorga la eliminación reservada al dueño.
    client.app.dependency_overrides[get_current_user] = lambda: CurrentUser(
        id=1,
        email="operator@example.com",
        full_name="Operador",
        roles=["OPERADOR"],
        permissions=["catalog:write"],
    )
    try:
        response = client.delete(f"/api/v1/products/{item['id']}")
        assert response.status_code == 403
        assert "dueño" in response.json()["error"]["message"]
    finally:
        client.app.dependency_overrides.pop(get_current_user)


def test_shared_photo_and_cleanup_failure(catalog_system, monkeypatch):
    client = catalog_system
    owner = login(client, "dueno", "123")
    item, _, photo = prepare(client, owner)
    other = product(client, owner, "foto-compartida")
    reference = "products/" + photo["url"].rsplit("/", 1)[-1]
    post(client, f"/products/{other['id']}/images", {"url": reference}, owner)
    assert client.delete(f"/api/v1/products/{item['id']}", headers=owner).status_code == 200
    assert client.get(photo["url"]).status_code == 200

    def locked_file(_):
        raise OSError("Archivo temporal bloqueado")

    monkeypatch.setattr(storage, "delete_image", locked_file)
    assert client.delete(f"/api/v1/products/{other['id']}", headers=owner).status_code == 200
    assert client.get(f"/api/v1/products/{other['id']}").status_code == 404
    assert list(get_settings().MEDIA_ROOT.glob("products/*.webp"))
