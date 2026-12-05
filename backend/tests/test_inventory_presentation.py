"""Prendas identificables en almacén, detalle y movimientos con los mismos permisos."""

from tests.test_admin_workflow_postgres import login, post, system  # noqa: F401


def create_stock(client, headers):
    product = post(client, "/products", {
        "sku": "polo-tierra", "name": "Polo Tierra", "description": "Polo de algodón.",
    }, headers)
    variants = [
        post(client, f"/products/{product['id']}/variants",
             {"size": size, "color": "Azul"}, headers)
        for size in ("4", "6")
    ]
    for variant in variants:
        post(client, "/inventory/adjustments", {
            "variant_id": variant["id"], "new_quantity": 20, "reason": "Ingreso inicial",
        }, headers)
    return product, variants


def test_inventory_identifies_product_images_price_and_history(system):  # noqa: F811
    client = system
    owner = login(client, "dueno", "123")
    product, variants = create_stock(client, owner)
    post(client, f"/products/{product['id']}/images",
         {"url": "products/modelo.webp", "position": 0}, owner)
    post(client, f"/products/{product['id']}/images",
         {"url": "products/talla6.webp", "variant_id": variants[1]["id"], "position": 1},
         owner)
    price_list = post(client, "/price-lists", {"code": "MINORISTA", "name": "Minorista"}, owner)
    response = client.put(
        f"/api/v1/variants/{variants[0]['id']}/prices/{price_list['id']}",
        headers=owner, json={"price": "29.90"},
    )
    assert response.status_code == 200
    first = client.get("/api/v1/inventory?page_size=1", headers=owner).json()
    second = client.get("/api/v1/inventory?page_size=1&page=2", headers=owner).json()
    assert first["meta"]["total_items"] == 2
    assert first["data"][0]["quantity"] == 20
    summary = first["data"][0]["variant"]
    assert summary["product_name"] == "Polo Tierra"
    assert summary["description"] == "Polo de algodón."
    assert summary["size"] == "4"
    assert summary["color"] == "Azul"
    assert summary["image_url"] == "/api/v1/media/products/modelo.webp"
    assert summary["price"] == "29.90"
    assert summary["barcode"] == variants[0]["barcode"]
    assert second["data"][0]["variant"]["image_url"] == "/api/v1/media/products/talla6.webp"
    assert second["data"][0]["variant"]["price"] is None
    detail = client.get(f"/api/v1/inventory/{variants[0]['id']}", headers=owner).json()["data"]
    assert detail["variant"] == summary
    history = client.get(
        "/api/v1/inventory/movements", params={"variant_id": variants[1]["id"]}, headers=owner,
    ).json()["data"]
    assert len(history) == 1
    assert history[0]["variant"]["product_name"] == "Polo Tierra"
    assert history[0]["variant"]["size"] == "6"
    assert history[0]["balance_after"] == 20
    # Las prendas inactivas y sin foto conservan su identificación en el historial.
    other = post(client, "/products", {"sku": "otro", "name": "Polo sin foto"}, owner)
    variant = post(client, f"/products/{other['id']}/variants",
                   {"size": "8", "color": "Rojo"}, owner)
    response = post(client, "/inventory/adjustments", {
        "variant_id": variant["id"], "new_quantity": 3, "reason": "Ingreso inicial",
    }, owner)
    assert response["variant"]["product_name"] == "Polo sin foto"
    assert response["variant"]["image_url"] is None
    client.patch(f"/api/v1/products/{other['id']}", headers=owner, json={"is_active": False})
    assert client.get(
        f"/api/v1/inventory/{variant['id']}", headers=owner
    ).json()["data"]["variant"]["is_active"] is False


def test_owner_and_operator_can_open_inventory_variant(system):  # noqa: F811
    client = system
    owner = login(client, "dueno", "123")
    _, variants = create_stock(client, owner)
    for role, username in (("OPERADOR", "trabajador"), ("VENDEDOR", "vendedor")):
        post(client, "/staff", {
            "username": username, "email": f"{username}@example.com",
            "full_name": username, "role": role, "password": "Password123",
        }, owner)
        token = login(client, username, "Password123")
        expected = 200 if role == "OPERADOR" else 403
        for path in ("/inventory", f"/inventory/{variants[0]['id']}", "/inventory/movements"):
            response = client.get("/api/v1" + path, headers=token)
            assert response.status_code == expected
            if role == "OPERADOR":
                data = response.json()["data"]
                row = data[0] if isinstance(data, list) else data
                assert row["variant"]["product_name"] == "Polo Tierra"
    assert client.get(f"/api/v1/inventory/{variants[0]['id']}").status_code == 401
