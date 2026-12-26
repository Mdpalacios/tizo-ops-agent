"""Consulta de órdenes con sus pagos, entrega, eventos y alertas."""

import re
from datetime import UTC, datetime
from typing import Any

from app.base_datos.conexion import leer_todo, obtener_supabase
from app.errores import NoEncontrado
from app.esquemas.operacion import Orden
from app.modelos.catalogos import ORDEN_PRIORIDAD
from app.reglas.codigos import normalizar_codigo
from app.reglas.deteccion import detectar_alertas, orden_activa

# Los listados no muestran la historia: solo el detalle la lee.
_CAMPOS_LISTA = "*, comercio:comercios(*), pagos(*), entrega:entregas(*)"
_CAMPOS = f"{_CAMPOS_LISTA}, eventos:eventos_orden(*)"
ESTADOS_CERRADOS = ["completada", "cancelada"]


def _convertir(fila: dict[str, Any], ahora: datetime) -> Orden:
    """Crea la orden y calcula sus alertas en este momento."""
    orden = Orden.model_validate(fila)
    orden.eventos.sort(key=lambda evento: evento.ocurrido_en)
    orden.alertas = detectar_alertas(orden, ahora)
    return orden


def _filtro_busqueda(busqueda: str) -> str | None:
    """Condición por código o nombre de comercio. None si no hay nada que buscar."""
    # Solo letras, números, espacios y guiones: el resto tiene significado en el filtro.
    texto = re.sub(r"[^\w\s-]", "", busqueda).strip()
    if not texto:
        return None
    comercios = obtener_supabase().table("comercios").select("id").ilike("nombre_comercio", f"*{texto}*").execute().data
    condiciones = [f'codigo_orden.ilike."*{texto}*"']
    if comercios:
        condiciones.append(f"comercio_id.in.({','.join(c['id'] for c in comercios)})")
    return ",".join(condiciones)


def listar_ordenes(
    busqueda: str = "", estado_orden: str = "", pais: str = "", solo_alertas: bool = False,
    solo_activas: bool = False, limite: int | None = None,
) -> list[Orden]:
    """Primero las órdenes con alertas más urgentes; después las más recientes.

    Las activas se leen todas, porque cualquiera puede tener una alerta. Con
    «limite», de las cerradas solo se leen las más recientes.
    """
    filtro = _filtro_busqueda(busqueda)
    if busqueda.strip() and filtro is None:
        return []

    def consulta(activas: bool | None):
        campos = _CAMPOS_LISTA.replace("comercios(*)", "comercios!inner(*)") if pais else _CAMPOS_LISTA
        base = obtener_supabase().table("ordenes").select(campos)
        if estado_orden:
            base = base.eq("estado_orden", estado_orden)
        if pais:
            base = base.eq("comercio.pais", pais)
        if filtro:
            base = base.or_(filtro)
        if activas is True:
            base = base.not_.in_("estado_orden", ESTADOS_CERRADOS)
        elif activas is False:
            base = base.in_("estado_orden", ESTADOS_CERRADOS)
        return base.order("fecha_creacion", desc=True).order("id")

    if solo_activas or solo_alertas:
        filas = leer_todo(lambda: consulta(True))
    elif limite:
        filas = leer_todo(lambda: consulta(True)) + consulta(False).limit(limite).execute().data
    else:
        filas = leer_todo(lambda: consulta(None))
    ahora = datetime.now(UTC)
    ordenes = [_convertir(fila, ahora) for fila in filas]
    ordenes.sort(key=lambda orden: orden.fecha_creacion, reverse=True)
    # sort es estable: dentro de cada prioridad se conserva la más reciente.
    ordenes.sort(key=lambda orden: ORDEN_PRIORIDAD[orden.alertas[0].nivel_prioridad] if orden.alertas else 9)
    if solo_alertas:
        ordenes = [orden for orden in ordenes if orden.alertas]
    return ordenes[:limite]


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
