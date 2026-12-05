"""Cargas y cola de etiquetas con PostgreSQL aislado del catálogo público."""

from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core.config import get_settings
from app.core.errors import ValidationError
from app.main import app, create_app
from app.modules.catalog import service, storage
from tests.test_admin_workflow_postgres import login, post, system  # noqa: F401


@pytest.fixture
def catalog_system(system, tmp_path, monkeypatch):  # noqa: F811
    monkeypatch.setattr(get_settings(), "MEDIA_ROOT", tmp_path)
    local_app = create_app()
    local_app.dependency_overrides.update(app.dependency_overrides)
    with TestClient(local_app) as client:
        yield client


def png():
    output = BytesIO()
    Image.new("RGB", (80, 100), "blue").save(output, "PNG")
    return output.getvalue()


def product(client, headers, sku):
    return post(client, "/products", {
        "sku": sku, "name": sku, "initial_variant": {"size": "4", "color": "Azul"},
    }, headers)


def test_upload_serves_relative_reference_and_shared_photos(catalog_system, tmp_path):
    client = catalog_system
    headers = login(client, "dueno", "123")
    item = product(client, headers, "modelo")
    path = f"/api/v1/products/{item['id']}/images/upload"
    response = client.post(path, headers=headers, files={"file": ("foto.png", png(), "image/png")})
    assert response.status_code == 201, response.text
    image = response.json()["data"]
    assert image["variant_id"] is None
    assert image["url"].startswith("/api/v1/media/products/")
    assert client.get(image["url"]).headers["content-type"] == "image/webp"
    assert len(list(tmp_path.glob("products/*.webp"))) == 1
    detail = client.get(f"/api/v1/products/{item['id']}").json()["data"]
    assert detail["images"] == [image]
    result = client.delete(
        f"/api/v1/products/{item['id']}/images/{image['id']}", headers=headers
    )
    assert result.status_code == 200
    assert client.get(image["url"]).status_code == 404
    assert not list(tmp_path.glob("products/*.webp"))


def test_invalid_upload_and_wrong_variant_leave_no_files(catalog_system, tmp_path):
    client = catalog_system
    headers = login(client, "dueno", "123")
    first = product(client, headers, "modelo-a")
    other = product(client, headers, "modelo-b")
    variant = client.get(f"/api/v1/products/{other['id']}/variants").json()["data"][0]
    path = f"/api/v1/products/{first['id']}/images/upload"
    assert client.post(path, files={"file": ("foto.png", png())}).status_code == 401
    response = client.post(
        path, headers=headers, files={"file": ("archivo.png", b"<script>bad</script>")},
    )
    assert response.status_code == 422
    response = client.post(
        path, headers=headers, files={"file": ("foto.png", png())},
        data={"variant_id": str(variant["id"])},
    )
    assert response.status_code == 404
    assert not list(tmp_path.glob("products/*.webp"))


def test_storage_limits_and_names(tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "MEDIA_ROOT", tmp_path)
    with pytest.raises(ValidationError):
        storage.save_image(b"x" * (storage.MAX_IMAGE_BYTES + 1))
    first, second = storage.save_image(png()), storage.save_image(png())
    assert first != second
    assert storage.image_url(first) == "/api/v1/media/" + first
    assert storage.image_url("https://example.com/a.png") == "https://example.com/a.png"


def test_failed_database_write_cleans_uploaded_file(catalog_system, tmp_path, monkeypatch):
    client = catalog_system
    headers = login(client, "dueno", "123")
    item = product(client, headers, "modelo")
    from app.db.session import get_db
    dependency = client.app.dependency_overrides[get_db]()
    db = next(dependency)
    try:
        def fail_commit():
            raise RuntimeError("test")
        monkeypatch.setattr(db, "commit", fail_commit)
        with pytest.raises(RuntimeError):
            service.upload_image(db, item["id"], BytesIO(png()))
        assert not list(tmp_path.glob("products/*.webp"))
    finally:
        dependency.close()


def test_pending_labels_confirmation_and_modified_size(catalog_system):
    client = catalog_system
    headers = login(client, "dueno", "123")
    item = product(client, headers, "modelo")
    second = post(client, f"/products/{item['id']}/variants", {
        "size": "6", "color": "Azul",
    }, headers)
    path = "/api/v1/labels/pending"
    result = client.get(path, headers=headers).json()
    assert result["meta"]["total_items"] == 2
    assert result["meta"]["total_codes"] == 2
    assert len({row["barcode"] for row in result["data"]}) == 2
    # La lectura de la cola y la vista previa no deben confirmar impresión.
    assert client.get(path, headers=headers).json()["meta"]["total_items"] == 2
    response = client.post("/api/v1/labels/printed", headers=headers,
                           json={"variant_ids": [second["id"]]})
    assert response.status_code == 200
    assert client.get(path, headers=headers).json()["meta"]["total_items"] == 1
    assert client.get(path, headers=headers).json()["meta"]["total_codes"] == 2
    # Reintentar la misma confirmación es seguro.
    assert client.post("/api/v1/labels/printed", headers=headers,
                       json={"variant_ids": [second["id"]]}).status_code == 200
    client.patch(f"/api/v1/variants/{second['id']}", headers=headers, json={"size": "8"})
    assert client.get(path, headers=headers).json()["meta"]["total_items"] == 2
    product(client, headers, "modelo-nuevo")
    updated = client.get(path, headers=headers).json()
    assert updated["meta"]["total_codes"] == 3
    assert updated["meta"]["total_items"] == 3
    assert len({row["barcode"] for row in updated["data"]}) == 3
