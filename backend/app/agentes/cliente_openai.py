"""Punto único de acceso a OpenAI."""

import logging
from functools import lru_cache
from typing import TypeVar

from openai import (
    APIConnectionError, APIStatusError, AuthenticationError, OpenAI, OpenAIError, RateLimitError,
)
from pydantic import BaseModel, ValidationError

from app.configuracion import obtener_configuracion
from app.errores import ServicioIaNoDisponible

registro = logging.getLogger("tizo_ops")
Contrato = TypeVar("Contrato", bound=BaseModel)


@lru_cache
def obtener_cliente() -> OpenAI:
    """Cliente compartido. Reintenta dos veces los fallos temporales."""
    return OpenAI(api_key=obtener_configuracion().openai_api_key, timeout=60, max_retries=2)


def traducir_error(error: OpenAIError) -> ServicioIaNoDisponible:
    """Convierte un fallo de OpenAI en un mensaje útil, sin exponer detalles."""
    registro.error("Fallo de OpenAI: %s: %s", type(error).__name__, error)
    if isinstance(error, AuthenticationError):
        return ServicioIaNoDisponible("La clave de OpenAI no es válida. Revisa la configuración del servidor.")
    if isinstance(error, RateLimitError):
        return ServicioIaNoDisponible("OpenAI rechazó la solicitud por límite de uso o falta de saldo.")
    if isinstance(error, APIConnectionError):
        return ServicioIaNoDisponible("No se pudo conectar con OpenAI. Intenta de nuevo.")
    if isinstance(error, APIStatusError) and error.status_code == 404:
        return ServicioIaNoDisponible("El modelo de OpenAI configurado no está disponible para esta cuenta.")
    return ServicioIaNoDisponible("OpenAI no pudo procesar la solicitud. Intenta de nuevo.")


def pedir_estructurado(
    modelo: str, instrucciones: str, entrada: str | list, contrato: type[Contrato], esfuerzo: str = "low",
) -> Contrato:
    """Pide una respuesta que cumpla el contrato Pydantic indicado.

    OpenAI recibe el esquema y su respuesta se valida de nuevo aquí.
    store=False evita que OpenAI conserve la conversación.
    """
    try:
        respuesta = obtener_cliente().responses.parse(
            model=modelo, instructions=instrucciones, input=entrada, text_format=contrato,
            reasoning={"effort": esfuerzo}, store=False,
        )
    except ValidationError as error:
        registro.error("Respuesta fuera de contrato (%s): %s", contrato.__name__, error)
        raise ServicioIaNoDisponible("La IA devolvió un resultado incompleto. Intenta de nuevo.") from error
    except OpenAIError as error:
        raise traducir_error(error) from error
    if respuesta.output_parsed is None:
        registro.error("Sin resultado estructurado. Estado: %s", respuesta.status)
        raise ServicioIaNoDisponible("La IA no pudo analizar este contenido.")
    return respuesta.output_parsed
