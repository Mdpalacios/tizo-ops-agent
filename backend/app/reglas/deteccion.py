"""Detección de incidencias comparando registros, sin IA.

Los umbrales son supuestos de demostración: Tizo no ha publicado los suyos.
Están juntos aquí para que Operaciones pueda ajustarlos en un solo lugar.
"""

from datetime import datetime, timedelta

from app.esquemas.operacion import Alerta, Orden
from app.modelos.catalogos import ORDEN_PRIORIDAD, NivelPrioridad, TipoIncidencia

MINUTOS_SIN_REPARTIDOR = 20
MINUTOS_SIN_REPARTIDOR_ALTA = 45
MINUTOS_PAGO_PENDIENTE = 30
MINUTOS_RETRASO_ALTA = 30
MINUTOS_RETRASO_CRITICA = 120
MINUTOS_SIN_ACTUALIZACION = 30

# Horas sin movimiento tras las que n8n recuerda una incidencia abierta.
HORAS_PARA_RECORDATORIO: dict[NivelPrioridad, int] = {
    NivelPrioridad.CRITICA: 1,
    NivelPrioridad.ALTA: 4,
    NivelPrioridad.MEDIA: 12,
    NivelPrioridad.BAJA: 24,
}

_ESTADOS_FINALES = {"completada", "cancelada"}


def orden_activa(orden: Orden) -> bool:
    """Una orden está activa hasta que se completa o se cancela."""
    return orden.estado_orden not in _ESTADOS_FINALES


def _minutos_desde(momento: datetime, ahora: datetime) -> int:
    """Minutos enteros transcurridos."""
    return int((ahora - momento) / timedelta(minutes=1))


def _duracion(minutos: int) -> str:
    """Expresa minutos de forma legible: «45 min», «3 h», «3 h 10 min»."""
    horas, resto = divmod(minutos, 60)
    if not horas:
        return f"{resto} min"
    return f"{horas} h {resto} min" if resto else f"{horas} h"


def pago_confirmado(orden: Orden) -> bool:
    """Solo el registro de pagos confirma un pago, nunca la orden ni una foto."""
    return any(pago.estado_pago == "confirmado" for pago in orden.pagos)


def _revisar_pagos(orden: Orden, ahora: datetime) -> list[Alerta]:
    """Compara lo que dice la orden con el registro de pagos."""
    diferencias: list[str] = []
    if orden.estado_pago == "confirmado" and not pago_confirmado(orden):
        diferencias.append("la orden figura como pagada y el registro no tiene un pago confirmado")
    if orden.estado_pago != "confirmado" and pago_confirmado(orden):
        diferencias.append(
            f"el registro tiene un pago confirmado y la orden figura como «{orden.estado_pago}»"
        )
    for pago in orden.pagos:
        if pago.monto != orden.monto_total or pago.moneda != orden.moneda:
            diferencias.append(
                f"la transacción {pago.referencia_transaccion} es de {pago.monto} {pago.moneda} "
                f"y la orden es de {orden.monto_total} {orden.moneda}"
            )
    if diferencias:
        return [Alerta(
            tipo_incidencia=TipoIncidencia.PAGO_INCONSISTENTE,
            nivel_prioridad=NivelPrioridad.ALTA,
            descripcion=f"Pago por revisar: {'; '.join(diferencias)}.",
        )]

    minutos = _minutos_desde(orden.fecha_creacion, ahora)
    if orden.estado_pago == "pendiente" and minutos >= MINUTOS_PAGO_PENDIENTE:
        return [Alerta(
            tipo_incidencia=TipoIncidencia.PAGO_PENDIENTE,
            nivel_prioridad=NivelPrioridad.MEDIA,
            descripcion=f"El pago sigue pendiente {_duracion(minutos)} después de crear la orden.",
        )]
    return []


def _revisar_entrega(orden: Orden, ahora: datetime) -> list[Alerta]:
    """Busca entregas sin repartidor, retrasadas o sin noticias."""
    entrega = orden.entrega
    if entrega is None:
        return []

    if entrega.estado_entrega == "fallida":
        return [Alerta(
            tipo_incidencia=TipoIncidencia.ENTREGA_FALLIDA,
            # Crítica si el cliente ya pagó y no recibió el pedido.
            nivel_prioridad=NivelPrioridad.CRITICA if pago_confirmado(orden) else NivelPrioridad.ALTA,
            descripcion="La entrega figura como fallida y la orden sigue abierta.",
        )]

    if entrega.estado_entrega == "pendiente_asignacion":
        minutos = _minutos_desde(entrega.ultima_actualizacion, ahora)
        if not pago_confirmado(orden) or minutos < MINUTOS_SIN_REPARTIDOR:
            return []
        urgente = minutos >= MINUTOS_SIN_REPARTIDOR_ALTA
        return [Alerta(
            tipo_incidencia=TipoIncidencia.ORDEN_SIN_REPARTIDOR,
            nivel_prioridad=NivelPrioridad.ALTA if urgente else NivelPrioridad.MEDIA,
            descripcion=f"Orden pagada y sin repartidor asignado desde hace {_duracion(minutos)}.",
        )]

    if entrega.estado_entrega not in ("asignada", "en_ruta"):
        return []
    minutos_sin_noticias = _minutos_desde(entrega.ultima_actualizacion, ahora)
    minutos_retraso = _minutos_desde(entrega.fecha_estimada, ahora) if entrega.fecha_estimada else 0
    if minutos_retraso > 0:
        if minutos_retraso >= MINUTOS_RETRASO_CRITICA:
            prioridad = NivelPrioridad.CRITICA
        elif minutos_retraso >= MINUTOS_RETRASO_ALTA:
            prioridad = NivelPrioridad.ALTA
        else:
            prioridad = NivelPrioridad.MEDIA
        return [Alerta(
            tipo_incidencia=TipoIncidencia.ENTREGA_RETRASADA,
            nivel_prioridad=prioridad,
            descripcion=(
                f"La entrega superó su hora estimada por {_duracion(minutos_retraso)}. "
                f"Última actualización hace {_duracion(minutos_sin_noticias)}."
            ),
        )]
    if minutos_sin_noticias >= MINUTOS_SIN_ACTUALIZACION:
        return [Alerta(
            tipo_incidencia=TipoIncidencia.ENTREGA_SIN_ACTUALIZACION,
            nivel_prioridad=NivelPrioridad.MEDIA,
            descripcion=f"La entrega no registra actualizaciones desde hace {_duracion(minutos_sin_noticias)}.",
        )]
    return []


def detectar_alertas(orden: Orden, ahora: datetime) -> list[Alerta]:
    """Devuelve las alertas de una orden, la más urgente primero."""
    if not orden_activa(orden):
        return []
    alertas = _revisar_pagos(orden, ahora) + _revisar_entrega(orden, ahora)
    return sorted(alertas, key=lambda alerta: ORDEN_PRIORIDAD[alerta.nivel_prioridad])
