"""Órdenes, comercios, pagos y entregas tal como los devuelve la API."""

from datetime import datetime
from decimal import Decimal

from app.esquemas.base import EsquemaApi
from app.modelos.catalogos import NivelPrioridad, TipoIncidencia


class Comercio(EsquemaApi):
    """Establecimiento afiliado."""

    codigo_comercio: str
    nombre_comercio: str
    pais: str
    ciudad: str
    estado_comercio: str
    es_demostracion: bool


class Pago(EsquemaApi):
    """Transacción con tarjeta según el registro de pagos."""

    referencia_transaccion: str
    metodo_pago: str
    estado_pago: str
    monto: Decimal
    moneda: str
    fecha_registro: datetime
    fecha_confirmacion: datetime | None = None


class Entrega(EsquemaApi):
    """Situación logística de la orden."""

    estado_entrega: str
    repartidor_referencia: str | None = None
    fecha_asignacion: datetime | None = None
    fecha_estimada: datetime | None = None
    fecha_entrega: datetime | None = None
    ultima_actualizacion: datetime


class EventoOrden(EsquemaApi):
    """Hecho registrado en la historia de la orden."""

    tipo_evento: str
    descripcion: str
    actor: str
    ocurrido_en: datetime


class Alerta(EsquemaApi):
    """Problema que las reglas detectan comparando registros."""

    tipo_incidencia: TipoIncidencia
    nivel_prioridad: NivelPrioridad
    descripcion: str


class Orden(EsquemaApi):
    """Orden con todo lo necesario para analizarla."""

    id: str
    codigo_orden: str
    comercio: Comercio
    resumen_pedido: str
    estado_orden: str
    estado_pago: str
    monto_total: Decimal
    moneda: str
    es_demostracion: bool
    fecha_creacion: datetime
    pagos: list[Pago] = []
    entrega: Entrega | None = None
    eventos: list[EventoOrden] = []
    alertas: list[Alerta] = []
