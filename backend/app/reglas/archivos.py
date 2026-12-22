"""Validación de fotografías y audios por su contenido real.

No se confía en la extensión ni en el tipo que declara el navegador.
"""

import io
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError

from app.errores import ErrorOperativo

MAXIMO_BYTES_FOTOGRAFIA = 12 * 1024 * 1024
MAXIMO_BYTES_AUDIO = 15 * 1024 * 1024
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
        imagen = ImageOps.exif_transpose(imagen).convert("RGB")
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError) as error:
        raise ErrorOperativo("El archivo no es una fotografía JPG, PNG o WebP válida.", 415) from error
    imagen.thumbnail((LADO_MAXIMO, LADO_MAXIMO))
    salida = io.BytesIO()
    imagen.save(salida, "JPEG", quality=88)
    return ArchivoValidado(salida.getvalue(), "image/jpeg", "jpg")


def _reconocer_audio(contenido: bytes) -> tuple[str, str] | None:
    """Identifica el contenedor de audio por sus primeros bytes."""
    if contenido.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio/webm", "webm"
    if contenido[4:8] == b"ftyp":
        return "audio/mp4", "m4a"
    if contenido.startswith(b"OggS"):
        return "audio/ogg", "ogg"
    if contenido.startswith(b"RIFF") and contenido[8:12] == b"WAVE":
        return "audio/wav", "wav"
    if contenido.startswith(b"ID3") or contenido[:2] in (b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"):
        return "audio/mpeg", "mp3"
    return None


def preparar_audio(contenido: bytes) -> ArchivoValidado:
    """Valida tamaño y formato del dictado."""
    if len(contenido) < 1000:
        raise ErrorOperativo("La grabación está vacía o es demasiado corta.")
    if len(contenido) > MAXIMO_BYTES_AUDIO:
        raise ErrorOperativo("La grabación supera los 15 MB.", 413)
    formato = _reconocer_audio(contenido)
    if formato is None:
        raise ErrorOperativo("El formato de audio no es compatible.", 415)
    return ArchivoValidado(contenido, *formato)
