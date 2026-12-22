"""Operaciones que ejecuta n8n. Las reglas viven aquí, no en los flujos."""

from datetime import UTC, datetime, timedelta

from app.base_datos.conexion import ejecutar_funcion
from app.esquemas.gestion import Incidencia
from app.reglas.deteccion import HORAS_PARA_RECORDATORIO
from app.servicios.incidencias import listar_incidencias, obtener_incidencia

_MAXIMO_MENSAJE = 300


def incidencias_sin_actualizacion() -> list[Incidencia]:
    """Incidencias abiertas que superan el plazo de su prioridad."""
    ahora = datetime.now(UTC)
    return [
        incidencia for incidencia in listar_incidencias(solo_abiertas=True)
        if ahora - incidencia.actualizada_en
        >= timedelta(hours=HORAS_PARA_RECORDATORIO[incidencia.nivel_prioridad])
    ]


def notificar_incidencia(incidencia_id: str, tipo: str) -> bool:
    """Entrega un aviso. Devuelve falso si ya se había entregado."""
    incidencia = obtener_incidencia(incidencia_id)
    referencia = incidencia.codigo_orden or "Sin orden identificada"
    encabezado = "Nueva incidencia" if tipo == "nueva_incidencia" else "Sin avances"
    return ejecutar_funcion("registrar_aviso", {
        "p_incidencia_id": incidencia_id, "p_tipo": tipo,
        "p_titulo": f"{encabezado} · prioridad {incidencia.nivel_prioridad} · {referencia}",
        "p_mensaje": incidencia.descripcion[:_MAXIMO_MENSAJE],
        "p_horas_minimas": HORAS_PARA_RECORDATORIO[incidencia.nivel_prioridad],
    })
