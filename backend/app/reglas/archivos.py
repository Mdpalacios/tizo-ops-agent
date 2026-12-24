"""Validación de fotografías por su contenido real.

No se confía en la extensión ni en el tipo que declara el navegador.
"""

import io
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError

from app.errores import ErrorOperativo

MAXIMO_BYTES_FOTOGRAFIA = 12 * 1024 * 1024
MAXIMO_PIXELES = 60_000_000
LADO_MAXIMO = 2048
_FORMATOS_IMAGEN = ("JPEG", "PNG", "WEBP")


@dataclass(frozen=True)
class ArchivoValidado:
    """Archivo comprobado, listo para guardar y procesar."""

    contenido: bytes
    tipo_mime: str
    extension: str


def preparar_fotografia(contenido: bytes) -> ArchivoValidado:
    """Valida la imagen, corrige su orientación y la reduce a 2048 px.

    Volver a codificarla elimina los metadatos EXIF, que pueden incluir la
    ubicación de la persona.
    """
    if not contenido:
        raise ErrorOperativo("La fotografía está vacía.")
    if len(contenido) > MAXIMO_BYTES_FOTOGRAFIA:
        raise ErrorOperativo("La fotografía supera los 12 MB.", 413)
    try:
        imagen = Image.open(io.BytesIO(contenido), formats=_FORMATOS_IMAGEN)
        if imagen.width * imagen.height > MAXIMO_PIXELES:
            raise ErrorOperativo("La fotografía tiene demasiada resolución.", 413)
        # En JPEG decodifica ya reducida: usa mucha menos memoria.
        imagen.draft("RGB", (LADO_MAXIMO, LADO_MAXIMO))
        imagen = ImageOps.exif_transpose(imagen).convert("RGB")
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError) as error:
        raise ErrorOperativo("El archivo no es una fotografía JPG, PNG o WebP válida.", 415) from error
    imagen.thumbnail((LADO_MAXIMO, LADO_MAXIMO))
    salida = io.BytesIO()
    imagen.save(salida, "JPEG", quality=88)
    return ArchivoValidado(salida.getvalue(), "image/jpeg", "jpg")
