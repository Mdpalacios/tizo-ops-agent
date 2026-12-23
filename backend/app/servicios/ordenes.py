"""Consulta de órdenes con sus pagos, entrega, eventos y alertas."""

from datetime import UTC, datetime
from typing import Any

from app.base_datos.conexion import leer_todo, obtener_supabase
from app.errores import NoEncontrado
from app.esquemas.operacion import Orden
from app.modelos.catalogos import ORDEN_PRIORIDAD
from app.reglas.codigos import normalizar_codigo
from app.reglas.deteccion import detectar_alertas, orden_activa

_CAMPOS = "*, comercio:comercios(*), pagos(*), entrega:entregas(*), eventos:eventos_orden(*)"


def _convertir(fila: dict[str, Any], ahora: datetime) -> Orden:
    """Crea la orden y calcula sus alertas en este momento."""
    orden = Orden.model_validate(fila)
    orden.eventos.sort(key=lambda evento: evento.ocurrido_en)
    orden.alertas = detectar_alertas(orden, ahora)
    return orden


def listar_ordenes(
    busqueda: str = "", estado_orden: str = "", pais: str = "", solo_alertas: bool = False,
    solo_activas: bool = False,
) -> list[Orden]:
    """Órdenes recientes; primero las que tienen alertas más urgentes."""
    def consulta():
        base = obtener_supabase().table("ordenes").select(_CAMPOS)
        if estado_orden:
            base = base.eq("estado_orden", estado_orden)
        if solo_activas:
            base = base.not_.in_("estado_orden", ["completada", "cancelada"])
        return base.order("fecha_creacion", desc=True).order("id")

    filas = leer_todo(consulta)
    ahora = datetime.now(UTC)
    texto = busqueda.strip().lower()
    ordenes = [
        orden for orden in (_convertir(fila, ahora) for fila in filas)
        if (not texto or texto in f"{orden.codigo_orden} {orden.comercio.nombre_comercio}".lower())
        and (not pais or orden.comercio.pais == pais)
        and (not solo_alertas or orden.alertas)
    ]
    # sorted es estable: dentro de cada prioridad se conserva la más reciente.
    return sorted(
        ordenes,
        key=lambda orden: ORDEN_PRIORIDAD[orden.alertas[0].nivel_prioridad] if orden.alertas else 9,
    )


def buscar_orden(codigo: str | None) -> Orden | None:
    """Busca una orden por código. Devuelve None si no existe."""
    codigo_normalizado = normalizar_codigo(codigo)
    if codigo_normalizado is None:
        return None
    filas = (
        obtener_supabase().table("ordenes").select(_CAMPOS)
        .eq("codigo_orden", codigo_normalizado).execute().data
    )
    return _convertir(filas[0], datetime.now(UTC)) if filas else None


def obtener_orden(codigo: str) -> Orden:
    """Igual que buscar_orden, pero falla si la orden no existe."""
    orden = buscar_orden(codigo)
    if orden is None:
        raise NoEncontrado(f"No existe una orden con el código {codigo}.")
    return orden


def contar_por_estado(ordenes: list[Orden]) -> dict[str, int]:
    """Cuenta órdenes activas por estado."""
    conteo: dict[str, int] = {}
    for orden in filter(orden_activa, ordenes):
        conteo[orden.estado_orden] = conteo.get(orden.estado_orden, 0) + 1
    return conteo
