"""Endpoints de órdenes, panel, historial y notificaciones."""

from typing import Annotated, Literal

from fastapi import APIRouter, Query

from app.errores import ErrorOperativo
from app.esquemas.gestion import Indicadores, Notificacion, Perfil, RegistroAccion
from app.esquemas.operacion import Orden
from app.reglas.codigos import normalizar_codigo
from app.seguridad import Persona
from app.servicios import incidencias, ordenes, panel

enrutador = APIRouter(prefix="/api", tags=["Operación"])


@enrutador.get("/perfil")
def consultar_perfil(persona: Persona) -> Perfil:
    """Devuelve quién inició sesión y su rol."""
    return persona


@enrutador.get("/indicadores")
def consultar_indicadores(_: Persona) -> Indicadores:
    """Cifras del panel de operaciones."""
    return panel.calcular_indicadores()


@enrutador.get("/ordenes")
def consultar_ordenes(
    _: Persona,
    busqueda: Annotated[str, Query(max_length=60)] = "",
    estado_orden: Annotated[
        Literal["", "creada", "en_preparacion", "lista", "en_camino", "completada", "cancelada"],
        Query(alias="estadoOrden"),
    ] = "",
    pais: Literal["", "Nicaragua", "Guatemala"] = "",
    solo_alertas: Annotated[bool, Query(alias="soloAlertas")] = False,
    limite: Annotated[int, Query(ge=1, le=1000)] = 100,
) -> list[Orden]:
    """Órdenes con comercio, pagos, entrega y alertas."""
    return ordenes.listar_ordenes(busqueda, estado_orden, pais, solo_alertas, limite=limite)


@enrutador.get("/ordenes/{id_orden}")
def consultar_orden(id_orden: str, _: Persona) -> Orden:
    """Detalle de una orden por su código."""
    return ordenes.obtener_orden(id_orden)


@enrutador.get("/historial")
def consultar_historial(
    _: Persona,
    codigo_orden: Annotated[str, Query(alias="codigoOrden", max_length=20)] = "",
    desplazamiento: Annotated[int, Query(ge=0)] = 0,
    limite: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[RegistroAccion]:
    """Bitácora de análisis, decisiones y automatizaciones."""
    codigo = normalizar_codigo(codigo_orden)
    if codigo_orden.strip() and codigo is None:
        raise ErrorOperativo("El código de orden debe tener la forma TZ-1024.")
    return incidencias.listar_historial(codigo, desplazamiento, limite)


@enrutador.get("/notificaciones")
def consultar_notificaciones(_: Persona) -> list[Notificacion]:
    """Avisos entregados por n8n."""
    return panel.listar_notificaciones()


@enrutador.post("/notificaciones/leidas", status_code=204)
def marcar_leidas(_: Persona) -> None:
    """Marca los avisos como leídos."""
    panel.marcar_notificaciones_leidas()
