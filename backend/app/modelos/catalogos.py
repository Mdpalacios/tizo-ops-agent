"""Catálogos cerrados de valores.

Coinciden con las restricciones CHECK de base_datos/esquema.sql y con los
tipos de frontend/types. Si se agrega un valor, hay que hacerlo en los tres.
"""

from enum import StrEnum


class TipoIncidencia(StrEnum):
    """Clases de problema que el agente puede reconocer."""

    ORDEN_SIN_REPARTIDOR = "orden_sin_repartidor"
    PAGO_PENDIENTE = "pago_pendiente"
    PAGO_INCONSISTENTE = "pago_inconsistente"
    ENTREGA_RETRASADA = "entrega_retrasada"
    ENTREGA_SIN_ACTUALIZACION = "entrega_sin_actualizacion"
    ENTREGA_FALLIDA = "entrega_fallida"
    PROBLEMA_COMERCIO = "problema_comercio"
    PROBLEMA_PRODUCTO = "problema_producto"
    EVIDENCIA_ENTREGA = "evidencia_entrega"
    OTRA = "otra"


class NivelPrioridad(StrEnum):
    """Urgencia de atención."""

    CRITICA = "critica"
    ALTA = "alta"
    MEDIA = "media"
    BAJA = "baja"


# Orden numérico para comparar y ordenar: menor número = más urgente.
ORDEN_PRIORIDAD: dict[NivelPrioridad, int] = {
    NivelPrioridad.CRITICA: 0,
    NivelPrioridad.ALTA: 1,
    NivelPrioridad.MEDIA: 2,
    NivelPrioridad.BAJA: 3,
}


class EstadoIncidencia(StrEnum):
    """Ciclo de vida de una incidencia."""

    PENDIENTE = "pendiente"
    EN_SEGUIMIENTO = "en_seguimiento"
    RESUELTA = "resuelta"
    DESCARTADA = "descartada"


ESTADOS_ABIERTOS = (EstadoIncidencia.PENDIENTE, EstadoIncidencia.EN_SEGUIMIENTO)


class TipoAccion(StrEnum):
    """Acciones que el agente puede recomendar.

    La lista es cerrada a propósito: no contiene cancelar, reembolsar, cobrar
    ni cambiar estados, así que el modelo no puede proponerlas como acción.
    """

    VERIFICAR_ASIGNACION = "verificar_asignacion"
    CONTACTAR_REPARTIDOR = "contactar_repartidor"
    CONTACTAR_COMERCIO = "contactar_comercio"
    INFORMAR_CLIENTE = "informar_cliente"
    ESCALAR_A_PAGOS = "escalar_a_pagos"
    SOLICITAR_INFORMACION = "solicitar_informacion"
    VALIDAR_EVIDENCIA = "validar_evidencia"
    DAR_SEGUIMIENTO = "dar_seguimiento"


class TipoDocumento(StrEnum):
    """Qué muestra una fotografía."""

    ETIQUETA_ORDEN = "etiqueta_orden"
    COMPROBANTE_PAGO = "comprobante_pago"
    EVIDENCIA_ENTREGA = "evidencia_entrega"
    PRODUCTO = "producto"
    PANTALLA_OPERATIVA = "pantalla_operativa"
    OTRO = "otro"
