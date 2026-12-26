"""Punto único de acceso a la API de Gemini."""

import logging
from functools import lru_cache
from typing import TypeVar

import httpx2
from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from app.configuracion import obtener_configuracion
from app.errores import ServicioIaNoDisponible

registro = logging.getLogger("tizo_ops")
Contrato = TypeVar("Contrato", bound=BaseModel)

# Incluye el razonamiento del modelo, por eso es holgado.
MAXIMO_TOKENS = 16_000
FALLOS_GEMINI = (errors.APIError, httpx2.HTTPError)


@lru_cache
def obtener_cliente() -> genai.Client:
    """Cliente compartido. Reintenta una vez los fallos temporales."""
    return genai.Client(
        api_key=obtener_configuracion().gemini_api_key,
        http_options=types.HttpOptions(
            timeout=50_000, retry_options=types.HttpRetryOptions(attempts=2)
        ),
    )


def traducir_error(error: Exception) -> ServicioIaNoDisponible:
    """Convierte un fallo de Gemini en un mensaje útil, sin nombrar al proveedor."""
    registro.error("Fallo de Gemini: %s: %s", type(error).__name__, error)
    if not isinstance(error, errors.APIError):
        return ServicioIaNoDisponible("No se pudo conectar con el servicio de análisis. Intenta de nuevo.")
    if error.code in (401, 403) or "API_KEY_INVALID" in str(error):
        return ServicioIaNoDisponible("El servicio de análisis rechazó su clave. Revisa la configuración del servidor.")
    if error.code == 402:
        return ServicioIaNoDisponible("El servicio de análisis no tiene saldo. Avisa a quien administra la aplicación.")
    if error.code == 404:
        return ServicioIaNoDisponible("El servicio de análisis no está bien configurado. Avisa a quien lo administra.")
    if error.code == 429:
        return ServicioIaNoDisponible(
            "Se alcanzó el límite de análisis. Espera un minuto; si continúa, se agotó la cuota del día."
        )
    return ServicioIaNoDisponible("No se pudo procesar la solicitud. Intenta de nuevo.")


def generar(
    contenido: types.ContentListUnion, instrucciones: str,
    esfuerzo: types.ThinkingLevel = types.ThinkingLevel.LOW, **opciones: object,
) -> types.GenerateContentResponse:
    """Llama al modelo y comprueba que haya terminado su respuesta."""
    try:
        respuesta = obtener_cliente().models.generate_content(
            model=obtener_configuracion().gemini_modelo, contents=contenido,
            config=types.GenerateContentConfig(
                system_instruction=instrucciones, max_output_tokens=MAXIMO_TOKENS, store=False,
                thinking_config=types.ThinkingConfig(thinking_level=esfuerzo), **opciones,
            ),
        )
    except FALLOS_GEMINI as error:
        raise traducir_error(error) from error
    motivo = respuesta.candidates[0].finish_reason if respuesta.candidates else "solicitud bloqueada"
    if motivo != types.FinishReason.STOP:
        registro.error("Gemini no terminó su respuesta. Motivo: %s", motivo)
        raise ServicioIaNoDisponible("No se pudo analizar este contenido. Intenta de nuevo.")
    return respuesta


def pedir_estructurado(
    instrucciones: str, entrada: types.ContentListUnion, contrato: type[Contrato],
    esfuerzo: types.ThinkingLevel = types.ThinkingLevel.LOW,
) -> Contrato:
    """Pide una respuesta que cumpla el contrato Pydantic indicado.

    Gemini recibe el esquema y su respuesta se valida de nuevo aquí.
    """
    respuesta = generar(
        entrada, instrucciones, esfuerzo,
        response_mime_type="application/json", response_json_schema=contrato.model_json_schema(),
    )
    try:
        return contrato.model_validate_json(respuesta.text or "")
    except ValidationError as error:
        registro.error("Respuesta fuera de contrato (%s): %s", contrato.__name__, error)
        raise ServicioIaNoDisponible("El análisis quedó incompleto. Intenta de nuevo.") from error
