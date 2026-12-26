"""Incidencias, recomendaciones, decisiones humanas e historial."""

from datetime import UTC, datetime
from typing import Any

from app.base_datos.conexion import ejecutar_funcion, leer_todo, obtener_supabase, registrar_accion
from app.base_datos.evidencias import listar_evidencias
from app.errores import ErrorOperativo, NoEncontrado
from app.esquemas.gestion import (
    ActualizacionIncidencia, Analisis, DetalleIncidencia, Incidencia, Recomendacion, RegistroAccion,
    RegistroIncidencia, RegistroManual, ResultadoDeteccion,
)
from app.esquemas.ia import ResultadoAnalisis
from app.modelos.catalogos import ESTADOS_ABIERTOS, ORDEN_PRIORIDAD
from app.reglas.codigos import exigir_codigo_valido, ocultar_tarjetas
from app.servicios.capturas import convertir_captura, obtener_captura
from app.servicios.ordenes import listar_ordenes, obtener_orden

_CAMPOS = "*, orden:ordenes(codigo_orden, comercio:comercios(nombre_comercio, pais))"
_CAMPOS_RECOMENDACION = (
    f"*, persona:perfiles(nombre_completo), incidencia:incidencias({_CAMPOS})"
)
_CAMPOS_ACCION = "*, persona:perfiles(nombre_completo), orden:ordenes(codigo_orden)"
MAXIMO_REGISTROS = 200


# ------------------------------------------------------------ Conversiones


def _datos_incidencia(fila: dict[str, Any]) -> dict[str, Any]:
    """Aplana la orden y el comercio dentro de la incidencia."""
    orden = fila.get("orden") or {}
    comercio = orden.get("comercio") or {}
    return {
        **fila, "codigo_orden": orden.get("codigo_orden"),
        "nombre_comercio": comercio.get("nombre_comercio"), "pais": comercio.get("pais"),
    }


def _convertir_recomendacion(fila: dict[str, Any]) -> Recomendacion:
    """Adapta una recomendación con el nombre de quien decidió."""
    incidencia = fila.get("incidencia")
    return Recomendacion(**{
        **fila, "id_incidencia": fila["incidencia_id"],
        "decidida_por": (fila.get("persona") or {}).get("nombre_completo"),
        "incidencia": Incidencia(**_datos_incidencia(incidencia)) if incidencia else None,
    })


def convertir_analisis(fila: dict[str, Any]) -> Analisis:
    """Adapta un análisis guardado."""
    return Analisis(
        id=fila["id"], id_incidencia=fila["incidencia_id"], modelo_utilizado=fila["modelo_utilizado"],
        version_instrucciones=fila["version_instrucciones"], creado_en=fila["creado_en"],
        resultado=ResultadoAnalisis.model_validate(fila["resultado_validado"]),
    )


def _convertir_accion(fila: dict[str, Any]) -> RegistroAccion:
    """Adapta una entrada de la bitácora."""
    return RegistroAccion(**{
        **fila, "id_incidencia": fila["incidencia_id"],
        "codigo_orden": (fila.get("orden") or {}).get("codigo_orden"),
        "nombre_persona": (fila.get("persona") or {}).get("nombre_completo"),
    })


# ---------------------------------------------------------------- Lectura


def listar_incidencias(
    estado: str = "", prioridad: str = "", solo_abiertas: bool = False, orden_id: str | None = None,
    limite: int = MAXIMO_REGISTROS,
) -> list[Incidencia]:
    """Incidencias ordenadas por prioridad y, dentro de ella, la más antigua primero."""
    def consulta():
        base = obtener_supabase().table("incidencias").select(_CAMPOS)
        if estado:
            base = base.eq("estado_incidencia", estado)
        if prioridad:
            base = base.eq("nivel_prioridad", prioridad)
        if solo_abiertas:
            base = base.in_("estado_incidencia", list(ESTADOS_ABIERTOS))
        if orden_id:
            base = base.eq("orden_id", orden_id)
        return base.order("creada_en", desc=True).order("id")

    # Las abiertas se leen completas; las cerradas crecen sin fin y se recortan.
    if solo_abiertas or estado in ESTADOS_ABIERTOS:
        filas = leer_todo(consulta)
    else:
        filas = consulta().limit(limite).execute().data
    incidencias = [Incidencia(**_datos_incidencia(fila)) for fila in filas]
    return sorted(incidencias, key=lambda i: (ORDEN_PRIORIDAD[i.nivel_prioridad], i.creada_en))


def _leer_incidencia(incidencia_id: str) -> dict[str, Any]:
    """Lee una incidencia o falla con un mensaje claro."""
    filas = obtener_supabase().table("incidencias").select(_CAMPOS).eq("id", incidencia_id).execute().data
    if not filas:
        raise NoEncontrado("La incidencia no existe.")
    return filas[0]


def obtener_incidencia(incidencia_id: str) -> Incidencia:
    """Datos principales de una incidencia."""
    return Incidencia(**_datos_incidencia(_leer_incidencia(incidencia_id)))


def obtener_detalle(incidencia_id: str) -> DetalleIncidencia:
    """Expediente: captura, evidencias, análisis, recomendaciones y bitácora."""
    fila = _leer_incidencia(incidencia_id)
    supabase = obtener_supabase()
    captura_id = fila["captura_id"]
    analisis = (
        supabase.table("analisis_ia").select("*").eq("incidencia_id", incidencia_id)
        .order("creado_en", desc=True).execute().data
    )
    recomendaciones = (
        supabase.table("recomendaciones").select("*, persona:perfiles(nombre_completo)")
        .eq("incidencia_id", incidencia_id).order("creada_en", desc=True).execute().data
    )
    acciones = (
        supabase.table("registro_acciones").select(_CAMPOS_ACCION).eq("incidencia_id", incidencia_id)
        .order("creado_en", desc=True).execute().data
    )
    # Un análisis sumado a la incidencia puede traer su propia fotografía.
    capturas = dict.fromkeys(filter(None, [captura_id, *(a["captura_id"] for a in analisis)]))
    return DetalleIncidencia(**{
        **_datos_incidencia(fila),
        "captura": convertir_captura(obtener_captura(captura_id)) if captura_id else None,
        "evidencias": [evidencia for id_ in capturas for evidencia in listar_evidencias(id_)],
        "analisis": [convertir_analisis(a) for a in analisis],
        "recomendaciones": [_convertir_recomendacion(r) for r in recomendaciones],
        "acciones": [_convertir_accion(a) for a in acciones],
    })


def listar_recomendaciones(estado: str = "", limite: int = MAXIMO_REGISTROS) -> list[Recomendacion]:
    """Recomendaciones; las más recientes primero."""
    def consulta():
        base = obtener_supabase().table("recomendaciones").select(_CAMPOS_RECOMENDACION)
        if estado:
            base = base.eq("estado_recomendacion", estado)
        return base.order("creada_en", desc=True).order("id")

    if estado == "pendiente":
        filas = leer_todo(consulta)
    else:
        filas = consulta().limit(limite).execute().data
    return [_convertir_recomendacion(fila) for fila in filas]


def listar_historial(
    codigo_orden: str | None = None, desplazamiento: int = 0, limite: int = 50
) -> list[RegistroAccion]:
    """Bitácora de acciones, de la más reciente a la más antigua."""
    # «!inner» descarta las acciones sin orden cuando se filtra por código.
    campos = _CAMPOS_ACCION.replace("ordenes(", "ordenes!inner(") if codigo_orden else _CAMPOS_ACCION
    consulta = obtener_supabase().table("registro_acciones").select(campos)
    if codigo_orden:
        consulta = consulta.eq("orden.codigo_orden", codigo_orden)
    filas = (
        consulta.order("creado_en", desc=True).order("id")
        .range(desplazamiento, desplazamiento + limite - 1).execute().data
    )
    return [_convertir_accion(fila) for fila in filas]


# -------------------------------------------------------------- Escritura


def registrar_incidencia(datos: RegistroIncidencia, usuario_id: str) -> tuple[Incidencia, bool]:
    """Confirma un análisis como incidencia. Devuelve si es nueva."""
    resultado = ejecutar_funcion("registrar_incidencia", {
        "p_analisis_id": datos.id_analisis, "p_usuario_id": usuario_id,
        "p_tipo_incidencia": datos.tipo_incidencia, "p_nivel_prioridad": datos.nivel_prioridad,
        "p_descripcion": datos.descripcion.strip(),
    })[0]
    return obtener_incidencia(resultado["id_incidencia"]), resultado["es_nueva"]


def registrar_manual(datos: RegistroManual, usuario_id: str) -> tuple[Incidencia, bool]:
    """Registra una incidencia sin IA. Devuelve si es nueva."""
    codigo = exigir_codigo_valido(datos.codigo_orden)
    resultado = ejecutar_funcion("registrar_incidencia_manual", {
        "p_usuario_id": usuario_id, "p_orden_id": obtener_orden(codigo).id if codigo else None,
        "p_tipo_incidencia": datos.tipo_incidencia, "p_nivel_prioridad": datos.nivel_prioridad,
        "p_descripcion": ocultar_tarjetas(datos.descripcion.strip()),
    })[0]
    return obtener_incidencia(resultado["id_incidencia"]), resultado["es_nueva"]


def decidir_recomendacion(recomendacion_id: str, usuario_id: str, decision: str, comentario: str) -> Incidencia:
    """Aprueba o rechaza. No ejecuta la acción: la hace una persona."""
    incidencia_id = ejecutar_funcion("decidir_recomendacion", {
        "p_recomendacion_id": recomendacion_id, "p_usuario_id": usuario_id,
        "p_decision": decision, "p_comentario": comentario.strip(),
    })
    return obtener_incidencia(incidencia_id)


def actualizar_incidencia(incidencia_id: str, cambio: ActualizacionIncidencia, usuario_id: str) -> Incidencia:
    """Cambia estado o prioridad y lo anota en la bitácora."""
    anterior = obtener_incidencia(incidencia_id)
    if anterior.estado_incidencia not in ESTADOS_ABIERTOS:
        raise ErrorOperativo("La incidencia ya está cerrada.", 409)
    nota = (cambio.nota or "").strip() or None
    valores: dict[str, Any] = {"actualizada_en": datetime.now(UTC).isoformat()}
    if cambio.nivel_prioridad:
        valores["nivel_prioridad"] = cambio.nivel_prioridad
    if cambio.estado_incidencia:
        valores["estado_incidencia"] = cambio.estado_incidencia
        if cambio.estado_incidencia not in ESTADOS_ABIERTOS:
            valores["nota_resolucion"] = nota
    # El filtro por estado evita pisar un cierre hecho por otra persona.
    filas = (
        obtener_supabase().table("incidencias").update(valores).eq("id", incidencia_id)
        .eq("estado_incidencia", anterior.estado_incidencia).execute().data
    )
    if not filas:
        raise ErrorOperativo("Otra persona cambió esta incidencia. Actualiza la página.", 409)
    registrar_accion(
        "incidencia_actualizada", origen="persona", usuario_id=usuario_id, incidencia_id=incidencia_id,
        orden_id=filas[0]["orden_id"],
        detalle={
            "estadoAnterior": anterior.estado_incidencia, "estadoNuevo": filas[0]["estado_incidencia"],
            "prioridadAnterior": anterior.nivel_prioridad, "prioridadNueva": filas[0]["nivel_prioridad"],
            "nota": nota,
        },
    )
    return obtener_incidencia(incidencia_id)


def detectar_incidencias(origen: str, usuario_id: str | None = None) -> tuple[ResultadoDeteccion, list[str]]:
    """Revisa las órdenes activas y crea una incidencia por cada alerta nueva.

    No duplica: omite las alertas que ya tienen una incidencia abierta del
    mismo tipo, sea cual sea su origen. Devuelve también los identificadores
    creados.
    """
    ordenes = listar_ordenes(solo_activas=True)
    abiertas = {(i.codigo_orden, i.tipo_incidencia) for i in listar_incidencias(solo_abiertas=True)}
    creadas: list[str] = []
    for orden in ordenes:
        for alerta in orden.alertas:
            if (orden.codigo_orden, alerta.tipo_incidencia) in abiertas:
                continue
            incidencia_id = ejecutar_funcion("crear_incidencia_automatica", {
                "p_orden_id": orden.id, "p_tipo_incidencia": alerta.tipo_incidencia,
                "p_nivel_prioridad": alerta.nivel_prioridad, "p_descripcion": alerta.descripcion,
                "p_origen": origen, "p_usuario_id": usuario_id,
            })
            if incidencia_id:
                creadas.append(incidencia_id)
    resultado = ResultadoDeteccion(ordenes_revisadas=len(ordenes), incidencias_creadas=len(creadas))
    return resultado, creadas
