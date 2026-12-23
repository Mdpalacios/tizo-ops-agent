"""Asistente conversacional con herramientas de solo lectura.

El modelo decide qué consultar; Python ejecuta la consulta. Ninguna
herramienta modifica datos.
"""

import time
from collections.abc import Callable
from typing import Any

from google.genai import types

from app.agentes.cliente_gemini import generar
from app.agentes.instrucciones import INSTRUCCIONES_ASISTENTE
from app.errores import ServicioIaNoDisponible
from app.esquemas.gestion import MensajeConversacion, RespuestaAsistente
from app.reglas.codigos import ocultar_tarjetas
from app.servicios.incidencias import listar_incidencias
from app.servicios.ordenes import buscar_orden, listar_ordenes

MAXIMO_VUELTAS = 5
MAXIMO_FILAS = 25
# Pasado este tiempo no se empieza otra vuelta.
SEGUNDOS_MAXIMOS = 90


def _consultar_orden(codigo_orden: str) -> Any:
    """Detalle completo de una orden."""
    orden = buscar_orden(codigo_orden)
    if orden is None:
        return {"encontrada": False, "mensaje": f"No existe la orden {codigo_orden}."}
    return {"encontrada": True, "orden": orden.model_dump(mode="json", exclude={"id"})}


def _buscar_ordenes(texto: str, solo_con_alertas: bool) -> Any:
    """Listado breve de órdenes por código o nombre de comercio."""
    ordenes = listar_ordenes(busqueda=texto, solo_alertas=solo_con_alertas)
    return {"total": len(ordenes), "ordenes": [
        {
            "codigo": orden.codigo_orden, "comercio": orden.comercio.nombre_comercio,
            "pais": orden.comercio.pais, "estado_orden": orden.estado_orden, "estado_pago": orden.estado_pago,
            "estado_entrega": orden.entrega.estado_entrega if orden.entrega else None,
            "alertas": [f"{a.nivel_prioridad}: {a.descripcion}" for a in orden.alertas],
        }
        for orden in ordenes[:MAXIMO_FILAS]
    ]}


def _consultar_incidencias(solo_abiertas: bool) -> Any:
    """Incidencias registradas, por prioridad."""
    incidencias = listar_incidencias(solo_abiertas=solo_abiertas)
    return {"total": len(incidencias), "incidencias": [
        i.model_dump(mode="json", exclude={"id", "notificada_en"}) for i in incidencias[:MAXIMO_FILAS]
    ]}


_FUNCIONES: dict[str, Callable[..., Any]] = {
    "consultar_orden": _consultar_orden,
    "buscar_ordenes": _buscar_ordenes,
    "consultar_incidencias": _consultar_incidencias,
}


def _herramienta(nombre: str, descripcion: str, propiedades: dict[str, Any]) -> types.FunctionDeclaration:
    """Declara una función cuyos argumentos son todos obligatorios."""
    return types.FunctionDeclaration(
        name=nombre, description=descripcion,
        parameters_json_schema={"type": "object", "properties": propiedades, "required": list(propiedades)},
    )


_HERRAMIENTAS = types.Tool(function_declarations=[
    _herramienta(
        "consultar_orden", "Detalle de una orden: comercio, pagos, entrega, eventos y alertas.",
        {"codigo_orden": {"type": "string", "description": "Código con la forma TZ-1024."}},
    ),
    _herramienta(
        "buscar_ordenes", "Lista órdenes por código o nombre de comercio, con sus alertas.",
        {
            "texto": {"type": "string", "description": "Texto a buscar. Vacío para todas."},
            "solo_con_alertas": {"type": "boolean"},
        },
    ),
    _herramienta(
        "consultar_incidencias", "Lista las incidencias registradas, de la más urgente a la menos urgente.",
        {"solo_abiertas": {"type": "boolean"}},
    ),
])


def _ejecutar_llamada(llamada: types.FunctionCall) -> types.Part:
    """Ejecuta la herramienta pedida y prepara su resultado para el modelo."""
    try:
        respuesta = {"output": _FUNCIONES[llamada.name](**llamada.args)}
    except (KeyError, TypeError):
        # El modelo pidió una función o unos argumentos que no existen: puede corregirse.
        respuesta = {"error": "La herramienta o sus argumentos no son válidos."}
    return types.Part(
        function_response=types.FunctionResponse(id=llamada.id, name=llamada.name, response=respuesta)
    )


def _describir_llamada(llamada: types.FunctionCall) -> str:
    """Texto para mostrar a la persona qué registros se consultaron."""
    if llamada.name == "consultar_orden":
        return f"Orden {llamada.args.get('codigo_orden', 'sin código')}"
    return "Listado de órdenes" if llamada.name == "buscar_ordenes" else "Listado de incidencias"


def responder_consulta(mensajes: list[MensajeConversacion]) -> RespuestaAsistente:
    """Responde consultando los registros las veces que haga falta."""
    conversacion = [
        types.Content(
            role="user" if m.autor == "persona" else "model", parts=[types.Part(text=ocultar_tarjetas(m.texto))]
        )
        for m in mensajes
    ]
    consultas: list[str] = []
    inicio = time.monotonic()
    for _ in range(MAXIMO_VUELTAS):
        if time.monotonic() - inicio > SEGUNDOS_MAXIMOS:
            break
        respuesta = generar(conversacion, INSTRUCCIONES_ASISTENTE, tools=[_HERRAMIENTAS])
        llamadas = respuesta.function_calls
        if not llamadas:
            texto = (respuesta.text or "").strip()
            if not texto:
                raise ServicioIaNoDisponible("La IA no generó una respuesta. Intenta de nuevo.")
            return RespuestaAsistente(texto=texto, consultas_realizadas=list(dict.fromkeys(consultas)))
        # El contenido se devuelve completo: incluye la firma del razonamiento.
        conversacion.append(respuesta.candidates[0].content)
        conversacion.append(types.Content(role="user", parts=[_ejecutar_llamada(c) for c in llamadas]))
        consultas += [_describir_llamada(c) for c in llamadas]
    raise ServicioIaNoDisponible("La consulta es demasiado amplia. Intenta con una pregunta más concreta.")
