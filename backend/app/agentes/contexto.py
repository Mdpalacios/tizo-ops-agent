"""Construcción del contexto que recibe la IA.

Separa físicamente lo verificado (base de datos) de lo reportado (dictado,
nota y fotografía). El modelo nunca recibe ambas cosas mezcladas.
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from app.esquemas.ia import HechoVerificado, RespuestaVision
from app.esquemas.operacion import Orden
from app.reglas.codigos import extraer_codigos, ocultar_tarjetas
from app.reglas.comparacion import advertencias_fotografia, comparar_fotografia

# Nicaragua y Guatemala comparten la misma hora (UTC-6) todo el año.
ZONA_OPERACION = ZoneInfo("America/Managua")
MAXIMO_EVENTOS = 12


@dataclass
class ContextoCaso:
    """Todo lo necesario para analizar un caso."""

    orden: Orden | None
    hechos: list[HechoVerificado]
    transcripcion: str | None = None
    descripcion: str | None = None
    fotografia: RespuestaVision | None = None
    codigo_no_encontrado: str | None = None
    diferencias: list[str] = field(default_factory=list)
    advertencias: list[str] = field(default_factory=list)

    def para_modelo(self) -> dict[str, Any]:
        """Estructura exacta que se envía a la IA y se guarda para auditoría."""
        return {
            "hechos_verificados": [{"id": hecho.id, "texto": hecho.texto} for hecho in self.hechos],
            "alertas_reglas": [
                alerta.model_dump(mode="json") for alerta in (self.orden.alertas if self.orden else [])
            ],
            "contenido_reportado": {
                "dictado": self.transcripcion,
                "nota_del_analista": self.descripcion,
                "lectura_fotografia": self.fotografia.model_dump(mode="json") if self.fotografia else None,
            },
            "diferencias_detectadas": self.diferencias,
        }

    def codigos_permitidos(self) -> set[str]:
        """Códigos que la respuesta puede mencionar sin estar inventándolos."""
        foto = self.fotografia
        return set(extraer_codigos(
            self.orden.codigo_orden if self.orden else None, self.codigo_no_encontrado,
            self.transcripcion, self.descripcion, foto.texto_extraido if foto else None,
            *(foto.codigos_orden_visibles if foto else []),
        ))


def _hora(momento: datetime | None) -> str:
    """Fecha y hora local de operación."""
    return momento.astimezone(ZONA_OPERACION).strftime("%d/%m/%Y %H:%M") if momento else "sin registro"


def describir_orden(orden: Orden, incidencias_abiertas: list[str], ahora: datetime) -> list[HechoVerificado]:
    """Redacta los hechos verificados de una orden, sin intervención de la IA."""
    textos = [
        f"Hora actual: {_hora(ahora)} (Nicaragua y Guatemala).",
        f"La orden {orden.codigo_orden} existe. Pedido: {orden.resumen_pedido}. "
        f"Creada: {_hora(orden.fecha_creacion)}.",
        f"Comercio: {orden.comercio.nombre_comercio}, {orden.comercio.ciudad}, {orden.comercio.pais}. "
        f"Estado del comercio: {orden.comercio.estado_comercio}.",
        f"Estado de la orden: {orden.estado_orden}. Monto: {orden.monto_total} {orden.moneda}.",
        f"Estado de pago que muestra la orden: {orden.estado_pago}.",
    ]
    textos += [
        f"Registro de pagos: transacción {pago.referencia_transaccion}, estado {pago.estado_pago}, "
        f"{pago.monto} {pago.moneda}, confirmación: {_hora(pago.fecha_confirmacion)}."
        for pago in orden.pagos
    ] or ["El registro de pagos no tiene transacciones para esta orden."]
    if orden.entrega:
        entrega = orden.entrega
        textos.append(
            f"Entrega: {entrega.estado_entrega}. Repartidor: {entrega.repartidor_referencia or 'sin asignar'}. "
            f"Hora estimada: {_hora(entrega.fecha_estimada)}. Entregada: {_hora(entrega.fecha_entrega)}. "
            f"Última actualización: {_hora(entrega.ultima_actualizacion)}."
        )
    else:
        textos.append("La orden no tiene una entrega registrada.")
    textos += [
        f"Evento {_hora(evento.ocurrido_en)} ({evento.actor}): {evento.descripcion}"
        for evento in orden.eventos[-MAXIMO_EVENTOS:]
    ]
    textos += [f"Incidencia abierta de esta orden: {texto}" for texto in incidencias_abiertas]
    return [HechoVerificado(id=f"H{numero}", texto=texto) for numero, texto in enumerate(textos, 1)]


def construir_contexto(
    orden: Orden | None, incidencias_abiertas: list[str], ahora: datetime, *,
    codigo_solicitado: str | None = None, transcripcion: str | None = None,
    descripcion: str | None = None, fotografia: RespuestaVision | None = None,
) -> ContextoCaso:
    """Reúne hechos, contenido reportado y comparaciones objetivas."""
    advertencias: list[str] = []
    if orden:
        hechos = describir_orden(orden, incidencias_abiertas, ahora)
    else:
        texto = (
            f"No existe ninguna orden con el código {codigo_solicitado} en los registros."
            if codigo_solicitado else "No se identificó ningún código de orden."
        )
        hechos = [HechoVerificado(id="H1", texto=texto)]
        advertencias.append(texto)

    otros = set(extraer_codigos(
        transcripcion, descripcion, *(fotografia.codigos_orden_visibles if fotografia else [])
    )) - ({orden.codigo_orden} if orden else {codigo_solicitado})
    if otros:
        advertencias.append(
            f"También se mencionan otros códigos: {', '.join(sorted(otros))}. Comprueba cuál corresponde."
        )

    return ContextoCaso(
        orden=orden, hechos=hechos,
        transcripcion=ocultar_tarjetas(transcripcion) if transcripcion else None,
        descripcion=ocultar_tarjetas(descripcion) if descripcion else None,
        fotografia=fotografia, codigo_no_encontrado=None if orden else codigo_solicitado,
        diferencias=comparar_fotografia(fotografia, orden) if fotografia and orden else [],
        advertencias=advertencias + (advertencias_fotografia(fotografia, orden) if fotografia else []),
    )
