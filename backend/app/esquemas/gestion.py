"""Capturas, incidencias, decisiones, historial, indicadores y asistente."""

from datetime import datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import AfterValidator, Field, model_validator

from app.esquemas.base import EsquemaApi
from app.esquemas.ia import ResultadoAnalisis
from app.modelos.catalogos import EstadoIncidencia, NivelPrioridad, TipoIncidencia

# Sigue siendo texto, pero un valor que no es UUID se rechaza antes de llegar a la base.
Identificador = Annotated[str, AfterValidator(lambda valor: str(UUID(valor)))]

# --------------------------------------------------------------- Personas


class Perfil(EsquemaApi):
    """Persona autenticada."""

    id: str
    nombre_completo: str
    rol: Literal["analista", "consulta"]


# --------------------------------------------------------------- Capturas


class Captura(EsquemaApi):
    """Fotografía y/o descripción ya procesadas, pendientes de revisión."""

    id: str
    tipo_captura: Literal["fotografia", "texto", "mixta"]
    estado_captura: str
    codigo_orden_detectado: str | None = None
    codigos_en_conflicto: list[str] = []
    descripcion_operador: str | None = None
    datos_fotografia: dict[str, Any] | None = None
    repetida: bool = Field(default=False, description="El mismo contenido ya se había enviado.")
    id_incidencia: str | None = Field(default=None, description="Incidencia ya creada con esta captura.")
    creado_en: datetime | None = None


# --------------------------------------------------------------- Análisis


class SolicitudAnalisis(EsquemaApi):
    """Qué se analiza: una captura revisada, una orden o una incidencia."""

    id_captura: Identificador | None = None
    codigo_orden: str | None = Field(default=None, max_length=20)
    id_incidencia: Identificador | None = None
    descripcion_operador: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def exigir_objetivo(self) -> "SolicitudAnalisis":
        """Al menos uno de los tres identificadores es obligatorio."""
        if not (self.id_captura or self.codigo_orden or self.id_incidencia):
            raise ValueError("Indica una captura, una orden o una incidencia.")
        return self


class Analisis(EsquemaApi):
    """Análisis guardado."""

    id: str
    id_incidencia: str | None = None
    modelo_utilizado: str
    version_instrucciones: str
    creado_en: datetime
    resultado: ResultadoAnalisis


# --------------------------------------------------------- Incidencias


class RegistroIncidencia(EsquemaApi):
    """Confirmación humana: el análisis pasa a ser una incidencia."""

    id_analisis: Identificador
    tipo_incidencia: TipoIncidencia
    nivel_prioridad: NivelPrioridad
    descripcion: str = Field(min_length=5, max_length=2000)


class RegistroManual(EsquemaApi):
    """Incidencia que una persona registra sin pasar por la IA."""

    codigo_orden: str | None = Field(default=None, max_length=20)
    tipo_incidencia: TipoIncidencia
    nivel_prioridad: NivelPrioridad
    descripcion: str = Field(min_length=5, max_length=2000)


class ActualizacionIncidencia(EsquemaApi):
    """Cambio de estado o de prioridad hecho por una persona."""

    estado_incidencia: EstadoIncidencia | None = None
    nivel_prioridad: NivelPrioridad | None = None
    nota: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def validar_cambio(self) -> "ActualizacionIncidencia":
        """Exige un cambio y, para cerrar, una nota de resolución."""
        if self.estado_incidencia is None and self.nivel_prioridad is None:
            raise ValueError("No hay cambios.")
        cierra = self.estado_incidencia in (EstadoIncidencia.RESUELTA, EstadoIncidencia.DESCARTADA)
        if cierra and not (self.nota or "").strip():
            raise ValueError("La nota de resolución es obligatoria para cerrar.")
        return self


class Incidencia(EsquemaApi):
    """Incidencia en un listado."""

    id: str
    codigo_orden: str | None
    nombre_comercio: str | None
    pais: str | None
    tipo_incidencia: TipoIncidencia
    nivel_prioridad: NivelPrioridad
    descripcion: str
    estado_incidencia: EstadoIncidencia
    origen_deteccion: str
    nota_resolucion: str | None = None
    creada_en: datetime
    actualizada_en: datetime
    notificada_en: datetime | None = None


class Recomendacion(EsquemaApi):
    """Acción sugerida y la decisión tomada sobre ella."""

    id: str
    id_incidencia: str
    tipo_accion: str
    accion_recomendada: str
    justificacion: str
    destinatario_mensaje: str | None = None
    mensaje_sugerido: str | None = None
    estado_recomendacion: Literal["pendiente", "aprobada", "rechazada"]
    comentario_decision: str | None = None
    decidida_por: str | None = None
    decidida_en: datetime | None = None
    creada_en: datetime
    incidencia: Incidencia | None = None


class Decision(EsquemaApi):
    """Comentario que acompaña una aprobación."""

    comentario: str = Field(default="", max_length=1000)


class DecisionRechazo(EsquemaApi):
    """Rechazar exige explicar el motivo."""

    comentario: str = Field(min_length=3, max_length=1000)


class Evidencia(EsquemaApi):
    """Archivo con enlace temporal."""

    tipo_archivo: Literal["fotografia"]
    tipo_mime: str
    enlace_temporal: str | None = Field(description="Nulo si la retención ya eliminó el archivo.")
    creado_en: datetime


class RegistroAccion(EsquemaApi):
    """Entrada de la bitácora de auditoría."""

    id: str
    origen: Literal["persona", "n8n", "sistema"]
    nombre_persona: str | None = None
    tipo_accion: str
    id_incidencia: str | None = None
    codigo_orden: str | None = None
    detalle: dict[str, Any]
    creado_en: datetime


class DetalleIncidencia(Incidencia):
    """Expediente completo de una incidencia."""

    captura: Captura | None = None
    evidencias: list[Evidencia] = []
    analisis: list[Analisis] = []
    recomendaciones: list[Recomendacion] = []
    acciones: list[RegistroAccion] = []


# ------------------------------------------- Panel, avisos y automatización


class ReporteOperativo(EsquemaApi):
    """Resumen generado por el flujo programado de n8n."""

    id: str
    titular: str
    resumen: str
    prioridades: list[str]
    modelo_utilizado: str
    creado_en: datetime


class Indicadores(EsquemaApi):
    """Cifras del panel de operaciones."""

    ordenes_activas: int
    ordenes_con_alerta: int
    incidencias_abiertas: int
    recomendaciones_pendientes: int
    ordenes_por_estado: dict[str, int]
    incidencias_por_prioridad: dict[str, int]
    incidencias_por_tipo: dict[str, int]
    incidencias_urgentes: list[Incidencia]
    ultimo_reporte: ReporteOperativo | None = None


class Notificacion(EsquemaApi):
    """Aviso entregado por n8n."""

    id: str
    id_incidencia: str | None = None
    tipo_notificacion: str
    titulo: str
    mensaje: str
    leida_en: datetime | None = None
    creada_en: datetime


class ResultadoDeteccion(EsquemaApi):
    """Resultado de revisar todas las órdenes activas."""

    ordenes_revisadas: int
    incidencias_creadas: int


# --------------------------------------------------------------- Asistente


class MensajeConversacion(EsquemaApi):
    """Turno de la conversación con el asistente."""

    autor: Literal["persona", "asistente"]
    texto: str = Field(min_length=1, max_length=4000)


class ConsultaAsistente(EsquemaApi):
    """Conversación completa; el último turno es la pregunta."""

    mensajes: list[MensajeConversacion] = Field(min_length=1, max_length=20)

    @model_validator(mode="after")
    def exigir_pregunta(self) -> "ConsultaAsistente":
        """El último mensaje debe ser de la persona."""
        if self.mensajes[-1].autor != "persona":
            raise ValueError("Falta la pregunta.")
        return self


class RespuestaAsistente(EsquemaApi):
    """Respuesta y registros que se consultaron para darla."""

    texto: str
    consultas_realizadas: list[str]
