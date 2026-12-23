"""Punto único de acceso a la API de Claude."""

import logging
from functools import lru_cache
from typing import Any, Literal, TypeVar

import anthropic
from pydantic import BaseModel, ValidationError

from app.configuracion import obtener_configuracion
from app.errores import ServicioIaNoDisponible

registro = logging.getLogger("tizo_ops")
Contrato = TypeVar("Contrato", bound=BaseModel)

# Si el modelo rechaza una solicitud por error, Claude la reintenta con otro modelo.
RESPALDO: dict[str, Any] = {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}
# Incluye el razonamiento del modelo, por eso es holgado.
MAXIMO_TOKENS = 16_000


@lru_cache
def obtener_cliente() -> anthropic.Anthropic:
    """Cliente compartido. Reintenta una vez los fallos temporales."""
    return anthropic.Anthropic(api_key=obtener_configuracion().anthropic_api_key, timeout=50, max_retries=1)


def traducir_error(error: anthropic.AnthropicError) -> ServicioIaNoDisponible:
    """Convierte un fallo de Claude en un mensaje útil, sin exponer detalles."""
    registro.error("Fallo de Claude: %s: %s", type(error).__name__, error)
    if isinstance(error, anthropic.AuthenticationError):
        return ServicioIaNoDisponible("La clave de Claude no es válida. Revisa la configuración del servidor.")
    if isinstance(error, anthropic.NotFoundError):
        return ServicioIaNoDisponible("El modelo de Claude configurado no está disponible para esta cuenta.")
    if isinstance(error, anthropic.RateLimitError):
        return ServicioIaNoDisponible("Claude alcanzó su límite de uso. Espera un minuto e intenta de nuevo.")
    if isinstance(error, anthropic.APIStatusError) and (
        error.type == "billing_error" or "credit balance" in str(error)
    ):
        return ServicioIaNoDisponible("La cuenta de la API de Claude no tiene saldo.")
    if isinstance(error, anthropic.APIConnectionError):
        return ServicioIaNoDisponible("No se pudo conectar con Claude. Intenta de nuevo.")
    return ServicioIaNoDisponible("Claude no pudo procesar la solicitud. Intenta de nuevo.")


def pedir_estructurado(
    instrucciones: str, entrada: str | list[dict[str, Any]], contrato: type[Contrato],
    esfuerzo: Literal["low", "medium", "high"] = "low",
) -> Contrato:
    """Pide una respuesta que cumpla el contrato Pydantic indicado.

    Claude recibe el esquema y su respuesta se valida de nuevo aquí.
    """
    try:
        respuesta = obtener_cliente().beta.messages.parse(
            model=obtener_configuracion().claude_modelo, max_tokens=MAXIMO_TOKENS, system=instrucciones,
            messages=[{"role": "user", "content": entrada}], output_format=contrato,
            output_config={"effort": esfuerzo}, **RESPALDO,
        )
    except ValidationError as error:
        registro.error("Respuesta fuera de contrato (%s): %s", contrato.__name__, error)
        raise ServicioIaNoDisponible("La IA devolvió un resultado incompleto. Intenta de nuevo.") from error
    except anthropic.AnthropicError as error:
        raise traducir_error(error) from error
    if respuesta.stop_reason != "end_turn" or respuesta.parsed_output is None:
        registro.error("Sin resultado estructurado. Motivo: %s", respuesta.stop_reason)
        raise ServicioIaNoDisponible("La IA no pudo analizar este contenido. Intenta de nuevo.")
    return respuesta.parsed_output
