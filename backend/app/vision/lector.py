"""Lectura de fotografías con el modelo de visión."""

import base64

from app.agentes.cliente_openai import pedir_estructurado
from app.agentes.instrucciones import INSTRUCCIONES_VISION
from app.configuracion import obtener_configuracion
from app.esquemas.ia import RespuestaVision
from app.reglas.archivos import ArchivoValidado
from app.reglas.codigos import ocultar_tarjetas


def leer_fotografia(fotografia: ArchivoValidado) -> RespuestaVision:
    """Extrae texto, campos y descripción de la imagen."""
    imagen = base64.b64encode(fotografia.contenido).decode()
    lectura = pedir_estructurado(
        obtener_configuracion().openai_modelo_vision, INSTRUCCIONES_VISION,
        [{"role": "user", "content": [
            {"type": "input_text", "text": "Lee esta fotografía."},
            {"type": "input_image", "detail": "high",
             "image_url": f"data:{fotografia.tipo_mime};base64,{imagen}"},
        ]}],
        RespuestaVision,
    )
    # Segunda barrera: el modelo tiene la instrucción de no copiar tarjetas.
    return lectura.model_copy(update={
        "texto_extraido": ocultar_tarjetas(lectura.texto_extraido),
        "descripcion_visual": ocultar_tarjetas(lectura.descripcion_visual),
    })
