"""Archivos del catálogo. PostgreSQL conserva solamente su referencia relativa."""

import warnings
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings
from app.core.errors import ValidationError

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 20_000_000


def storage_root() -> Path:
    return get_settings().MEDIA_ROOT.resolve()


def image_url(reference: str) -> str:
    if reference.startswith("products/"):
        return f"{get_settings().API_V1_PREFIX}/media/{reference}"
    return reference


def save_image(content: bytes) -> str:
    if not content or len(content) > MAX_IMAGE_BYTES:
        raise ValidationError("La imagen debe pesar hasta 10 MB.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(content)) as image:
                if image.format not in {"JPEG", "PNG", "WEBP"}:
                    raise ValidationError("Usa una imagen JPG, PNG o WebP.")
                if (
                    image.width * image.height > MAX_IMAGE_PIXELS
                    or getattr(image, "is_animated", False)
                ):
                    raise ValidationError("Usa una imagen fija de hasta 20 megapíxeles.")
                image.verify()
            with Image.open(BytesIO(content)) as image:
                mode = "RGBA" if image.has_transparency_data else "RGB"
                converted = ImageOps.exif_transpose(image).convert(mode)
                converted.thumbnail((2000, 2000))
                output = BytesIO()
                converted.save(output, format="WEBP", quality=88)
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError,
            Image.DecompressionBombWarning) as error:
        raise ValidationError("El archivo no es una imagen válida.") from error

    reference = f"products/{uuid4().hex}.webp"
    target = storage_root() / reference
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        with target.open("xb") as file:
            file.write(output.getvalue())
    except OSError:
        target.unlink(missing_ok=True)
        raise
    return reference


def delete_image(reference: str) -> None:
    if not reference.startswith("products/"):
        return
    root = storage_root()
    target = (root / reference).resolve()
    if target.is_relative_to(root / "products"):
        target.unlink(missing_ok=True)
