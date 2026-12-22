"""Asistente conversacional con herramientas de solo lectura.

El modelo decide qué consultar; Python ejecuta la consulta. Ninguna
herramienta modifica datos.
"""

import json
from collections.abc import Callable
from typing import Any

from openai import OpenAIError

from app.agentes.cliente_openai import obtener_cliente, traducir_error
from app.agentes.instrucciones import INSTRUCCIONES_ASISTENTE
from app.configuracion import obtener_configuracion
from app.errores import ServicioIaNoDisponible
from app.esquemas.gestion import MensajeConversacion, RespuestaAsistente
from app.reglas.codigos import ocultar_tarjetas
from app.servicios.incidencias import listar_incidencias
from app.servicios.ordenes import buscar_orden, listar_ordenes

MAXIMO_VUELTAS = 5
MAXIMO_FILAS = 25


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


def _herramienta(nombre: str, descripcion: str, propiedades: dict[str, Any]) -> dict[str, Any]:
    """Definición estricta: OpenAI garantiza que los argumentos cumplen el esquema."""
    return {
        "type": "function", "name": nombre, "description": descripcion, "strict": True,
        "parameters": {
            "type": "object", "properties": propiedades, "required": list(propiedades),
            "additionalProperties": False,
        },
    }


_HERRAMIENTAS = [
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
]


def _ejecutar_llamada(llamada: Any) -> dict[str, Any]:
    """Ejecuta la herramienta pedida y prepara su resultado para el modelo."""
    funcion = _FUNCIONES.get(llamada.name)
    resultado = funcion(**json.loads(llamada.arguments)) if funcion else {"error": "Herramienta desconocida."}
    return {
        "type": "function_call_output", "call_id": llamada.call_id,
        "output": json.dumps(resultado, ensure_ascii=False),
    }


def _describir_llamada(llamada: Any) -> str:
    """Texto para mostrar a la persona qué registros se consultaron."""
    if llamada.name == "consultar_orden":
        return f"Orden {json.loads(llamada.arguments)['codigo_orden']}"
    return "Listado de órdenes" if llamada.name == "buscar_ordenes" else "Listado de incidencias"


def responder_consulta(mensajes: list[MensajeConversacion]) -> RespuestaAsistente:
    """Responde consultando los registros las veces que haga falta."""
    conversacion: list[Any] = [
        {"role": "user" if m.autor == "persona" else "assistant", "content": ocultar_tarjetas(m.texto)}
        for m in mensajes
    ]
    consultas: list[str] = []
    for _ in range(MAXIMO_VUELTAS):
        try:
            respuesta = obtener_cliente().responses.create(
                model=obtener_configuracion().openai_modelo_texto, instructions=INSTRUCCIONES_ASISTENTE,
                input=conversacion, tools=_HERRAMIENTAS, reasoning={"effort": "low"}, store=False,
                # Sin almacenamiento, el razonamiento viaja cifrado entre vueltas.
                include=["reasoning.encrypted_content"],
            )
        except OpenAIError as error:
            raise traducir_error(error) from error
        llamadas = [elemento for elemento in respuesta.output if elemento.type == "function_call"]
        if not llamadas:
            if not respuesta.output_text.strip():
                raise ServicioIaNoDisponible("La IA no generó una respuesta. Intenta de nuevo.")
            return RespuestaAsistente(
                texto=respuesta.output_text.strip(), consultas_realizadas=list(dict.fromkeys(consultas))
            )
        conversacion += respuesta.output
        conversacion += [_ejecutar_llamada(llamada) for llamada in llamadas]
        consultas += [_describir_llamada(llamada) for llamada in llamadas]
    raise ServicioIaNoDisponible("La consulta es demasiado amplia. Intenta con una pregunta más concreta.")
