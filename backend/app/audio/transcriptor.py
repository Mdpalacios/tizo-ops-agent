"""Transcripción de dictados con OpenAI."""

from openai import OpenAIError

from app.agentes.cliente_openai import obtener_cliente, traducir_error
from app.configuracion import obtener_configuracion
from app.errores import ErrorOperativo
from app.reglas.archivos import ArchivoValidado
from app.reglas.codigos import ocultar_tarjetas

# Orienta la escritura de códigos sin mencionar ninguno real: así el modelo
# no «escucha» una orden que nadie dijo.
_PISTA = (
    "Dictado de un analista de Operaciones de Tizo sobre órdenes, comercios, pagos y entregas. "
    "Los códigos de orden se escriben con las letras TZ, un guion y dígitos."
)


def transcribir_dictado(audio: ArchivoValidado) -> str:
    """Convierte el dictado en texto en español."""
    try:
        respuesta = obtener_cliente().audio.transcriptions.create(
            model=obtener_configuracion().openai_modelo_audio,
            file=(f"dictado.{audio.extension}", audio.contenido, audio.tipo_mime),
            prompt=_PISTA,
            extra_body={"languages": ["es"]},
        )
    except OpenAIError as error:
        raise traducir_error(error) from error
    texto = respuesta.text.strip()
    if not texto:
        raise ErrorOperativo("No se escuchó ninguna voz en la grabación. Intenta de nuevo.")
    return ocultar_tarjetas(texto)
