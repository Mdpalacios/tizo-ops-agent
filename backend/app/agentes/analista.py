"""Agente coordinador: razona sobre un caso y devuelve un resultado validado."""

import json
import logging
import time

from google.genai.types import ThinkingLevel

from app.agentes.cliente_gemini import pedir_estructurado
from app.agentes.contexto import ContextoCaso
from app.agentes.instrucciones import INSTRUCCIONES_ANALISIS
from app.errores import ServicioIaNoDisponible
from app.esquemas.ia import RespuestaAnalisis, ResultadoAnalisis
from app.reglas.salvaguardas import RespuestaNoFiable, aplicar_salvaguardas

registro = logging.getLogger("tizo_ops")
INTENTOS = 2
SEGUNDOS_PARA_REINTENTAR = 60


def analizar_caso(contexto: ContextoCaso) -> ResultadoAnalisis:
    """Pide el análisis y aplica las salvaguardas.

    Si la respuesta menciona una orden que no estaba en el contexto se pide
    una vez más, explicando el error. Si vuelve a fallar, no se guarda nada.
    """
    entrada = json.dumps(contexto.para_modelo(), ensure_ascii=False)
    correccion = ""
    inicio = time.monotonic()
    for _ in range(INTENTOS):
        # Sin tiempo para otro intento, el navegador ya habría dejado de esperar.
        if time.monotonic() - inicio > SEGUNDOS_PARA_REINTENTAR:
            break
        respuesta = pedir_estructurado(
            INSTRUCCIONES_ANALISIS + correccion, entrada, RespuestaAnalisis, esfuerzo=ThinkingLevel.MEDIUM,
        )
        try:
            return aplicar_salvaguardas(
                respuesta, contexto.orden, contexto.hechos, contexto.codigos_permitidos(),
                contexto.diferencias, contexto.advertencias,
            )
        except RespuestaNoFiable as error:
            registro.warning("Respuesta descartada: %s", error)
            correccion = f"\n\nTu respuesta anterior se descartó. {error}. Usa solo datos del JSON."
    raise ServicioIaNoDisponible(
        "La IA mencionó datos que no están en los registros y se descartó su respuesta. Intenta de nuevo."
    )
