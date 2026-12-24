"""Endpoints exclusivos de n8n, protegidos con la clave compartida."""

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends

from app.base_datos.evidencias import eliminar_evidencias_vencidas
from app.esquemas.gestion import Incidencia, Indicadores, ReporteOperativo, ResultadoDeteccion
from app.seguridad import exigir_automatizacion
from app.servicios import automatizaciones, incidencias, panel
from app.servicios.avisos import avisar_nueva_incidencia

enrutador = APIRouter(
    prefix="/api/automatizaciones", tags=["Automatizaciones"], dependencies=[Depends(exigir_automatizacion)]
)


@enrutador.get("/incidencias/{id_incidencia}")
def leer_incidencia(id_incidencia: UUID) -> Incidencia:
    """Flujo 1: datos de la incidencia y si ya se notificó."""
    return incidencias.obtener_incidencia(str(id_incidencia))


@enrutador.post("/incidencias/{id_incidencia}/avisos/{tipo}")
def entregar_aviso(id_incidencia: UUID, tipo: Literal["nueva_incidencia", "recordatorio"]) -> dict[str, bool]:
    """Flujos 1 y 2: entrega el aviso y lo registra. Es idempotente."""
    return {"entregado": automatizaciones.notificar_incidencia(str(id_incidencia), tipo)}


@enrutador.post("/deteccion")
def detectar_problemas(tareas: BackgroundTasks) -> ResultadoDeteccion:
    """Flujo 2: revisa las órdenes activas. Cada incidencia nueva activa el flujo 1."""
    resultado, creadas = incidencias.detectar_incidencias("n8n")
    for incidencia_id in creadas:
        tareas.add_task(avisar_nueva_incidencia, incidencia_id)
    return resultado


@enrutador.get("/incidencias-sin-actualizacion")
def leer_incidencias_sin_actualizacion() -> list[Incidencia]:
    """Flujo 2: incidencias que superan el plazo de su prioridad."""
    return automatizaciones.incidencias_sin_actualizacion()


@enrutador.get("/indicadores")
def leer_indicadores() -> Indicadores:
    """Flujo 3: cifras agrupadas por estado y prioridad."""
    return panel.calcular_indicadores()


@enrutador.post("/resumen")
def crear_resumen() -> ReporteOperativo:
    """Flujo 3: genera, guarda y anuncia el resumen operativo."""
    return panel.generar_reporte()


@enrutador.post("/retencion")
def aplicar_retencion() -> dict[str, int]:
    """Flujo 3: elimina los archivos que superaron el plazo de retención."""
    return {"archivosEliminados": eliminar_evidencias_vencidas()}
