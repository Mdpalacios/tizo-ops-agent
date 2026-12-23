"""Lectura de fotografías con Claude."""

import base64

from app.agentes.cliente_claude import pedir_estructurado
from app.agentes.instrucciones import INSTRUCCIONES_VISION
from app.esquemas.ia import RespuestaVision
from app.reglas.archivos import ArchivoValidado
from app.reglas.codigos import ocultar_tarjetas


def leer_fotografia(fotografia: ArchivoValidado) -> RespuestaVision:
    """Extrae texto, campos y descripción de la imagen."""
    imagen = base64.b64encode(fotografia.contenido).decode()
    lectura = pedir_estructurado(
        INSTRUCCIONES_VISION,
        [
            {"type": "image",
             "source": {"type": "base64", "media_type": fotografia.tipo_mime, "data": imagen}},
            {"type": "text", "text": "Lee esta fotografía."},
        ],
        RespuestaVision,
    )
    # Segunda barrera: el modelo tiene la instrucción de no copiar tarjetas.
    return lectura.model_copy(update={
        "texto_extraido": ocultar_tarjetas(lectura.texto_extraido),
        "descripcion_visual": ocultar_tarjetas(lectura.descripcion_visual),
    })
