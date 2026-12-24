"""Endpoints del agente: análisis, incidencias y recomendaciones."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Query

from app.agentes.asistente import responder_consulta
from app.esquemas.gestion import (
    ActualizacionIncidencia, Analisis, ConsultaAsistente, Decision, DecisionRechazo, DetalleIncidencia,
    Incidencia, Recomendacion, RegistroIncidencia, RegistroManual, RespuestaAsistente,
    ResultadoDeteccion, SolicitudAnalisis,
)
from app.modelos.catalogos import EstadoIncidencia, NivelPrioridad
from app.seguridad import Analista, AnalistaIa, Persona
from app.servicios import incidencias
from app.servicios.analisis import ejecutar_analisis
from app.servicios.avisos import avisar_nueva_incidencia

enrutador = APIRouter(prefix="/api", tags=["Agente"])


@enrutador.post("/agente/analizar")
def analizar(solicitud: SolicitudAnalisis, analista: AnalistaIa) -> Analisis:
    """Analiza una captura, una orden o una incidencia existente."""
    return ejecutar_analisis(solicitud, analista.id)


@enrutador.post("/agente/consultar")
def consultar(consulta: ConsultaAsistente, _: AnalistaIa) -> RespuestaAsistente:
    """Conversación con el asistente de solo lectura."""
    return responder_consulta(consulta.mensajes)


@enrutador.get("/incidencias")
def consultar_incidencias(
    _: Persona, estado: EstadoIncidencia | None = None, prioridad: NivelPrioridad | None = None,
    solo_abiertas: Annotated[bool, Query(alias="soloAbiertas")] = False,
    limite: Annotated[int, Query(ge=1, le=1000)] = 100,
) -> list[Incidencia]:
    """Incidencias por prioridad."""
    return incidencias.listar_incidencias(estado or "", prioridad or "", solo_abiertas, limite=limite)


@enrutador.post("/incidencias", status_code=201)
def registrar(datos: RegistroIncidencia, analista: Analista, tareas: BackgroundTasks) -> Incidencia:
    """Confirma un análisis como incidencia y avisa a n8n si es nueva."""
    incidencia, es_nueva = incidencias.registrar_incidencia(datos, analista.id)
    if es_nueva:
        tareas.add_task(avisar_nueva_incidencia, incidencia.id)
    return incidencia


@enrutador.post("/incidencias/manual", status_code=201)
def registrar_manual(datos: RegistroManual, analista: Analista, tareas: BackgroundTasks) -> Incidencia:
    """Registra una incidencia sin IA, por ejemplo si Gemini no responde."""
    incidencia, es_nueva = incidencias.registrar_manual(datos, analista.id)
    if es_nueva:
        tareas.add_task(avisar_nueva_incidencia, incidencia.id)
    return incidencia


@enrutador.post("/incidencias/detectar")
def detectar(analista: Analista, tareas: BackgroundTasks) -> ResultadoDeteccion:
    """Revisa todas las órdenes activas con las reglas de operación."""
    resultado, creadas = incidencias.detectar_incidencias("persona", analista.id)
    for incidencia_id in creadas:
        tareas.add_task(avisar_nueva_incidencia, incidencia_id)
    return resultado


@enrutador.get("/incidencias/{id_incidencia}")
def consultar_incidencia(id_incidencia: UUID, _: Persona) -> DetalleIncidencia:
    """Expediente completo de una incidencia."""
    return incidencias.obtener_detalle(str(id_incidencia))


@enrutador.patch("/incidencias/{id_incidencia}")
def actualizar(id_incidencia: UUID, cambio: ActualizacionIncidencia, analista: Analista) -> Incidencia:
    """Cambia el estado o la prioridad."""
    return incidencias.actualizar_incidencia(str(id_incidencia), cambio, analista.id)


@enrutador.get("/recomendaciones")
def consultar_recomendaciones(
    _: Persona, estado: Annotated[str, Query(pattern="^(|pendiente|aprobada|rechazada)$")] = "",
    limite: Annotated[int, Query(ge=1, le=1000)] = 100,
) -> list[Recomendacion]:
    """Acciones sugeridas por la IA."""
    return incidencias.listar_recomendaciones(estado, limite)


@enrutador.post("/recomendaciones/{id_recomendacion}/aprobar")
def aprobar(id_recomendacion: UUID, decision: Decision, analista: Analista) -> Incidencia:
    """Registra la aprobación humana. No ejecuta la acción."""
    return incidencias.decidir_recomendacion(
        str(id_recomendacion), analista.id, "aprobada", decision.comentario
    )


@enrutador.post("/recomendaciones/{id_recomendacion}/rechazar")
def rechazar(id_recomendacion: UUID, decision: DecisionRechazo, analista: Analista) -> Incidencia:
    """Registra el rechazo con su motivo."""
    return incidencias.decidir_recomendacion(
        str(id_recomendacion), analista.id, "rechazada", decision.comentario
    )
