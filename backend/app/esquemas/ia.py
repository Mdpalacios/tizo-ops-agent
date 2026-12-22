"""Contratos con los modelos de OpenAI y resultado final del análisis.

Hay dos niveles:
  * «Respuesta...»: lo que el modelo debe devolver (salida estructurada).
  * «ResultadoAnalisis»: lo que se guarda, después de las salvaguardas.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.esquemas.base import EsquemaApi
from app.modelos.catalogos import NivelPrioridad, TipoAccion, TipoDocumento, TipoIncidencia


class ContratoModelo(BaseModel):
    """Base de las salidas estructuradas: no admite campos adicionales."""

    model_config = ConfigDict(extra="forbid")


class RespuestaVision(ContratoModelo):
    """Lo que el modelo de visión lee en una fotografía."""

    tipo_documento: TipoDocumento
    es_legible: bool = Field(description="Falso si el texto o el contenido relevante no se distingue.")
    texto_extraido: str = Field(description="Texto visible, literal. Vacío si no hay.")
    codigos_orden_visibles: list[str] = Field(description="Códigos con forma TZ-1234 que se leen.")
    monto_visible: str | None = Field(description="Monto total impreso, solo dígitos y punto decimal.")
    moneda_visible: Literal["NIO", "GTQ", "USD"] | None
    fecha_visible: str | None
    referencia_visible: str | None = Field(description="Referencia de transacción impresa.")
    comercio_visible: str | None
    descripcion_visual: str = Field(description="Qué se observa, en una o dos frases objetivas.")
    confianza: float = Field(ge=0, le=1)


class RespuestaAnalisis(ContratoModelo):
    """Lo que el modelo de razonamiento propone sobre el caso."""

    hay_incidencia: bool
    tipo_incidencia: TipoIncidencia
    nivel_prioridad: NivelPrioridad
    resumen: str = Field(description="Qué ocurre, en una o dos frases.")
    analisis: str
    justificacion: str = Field(description="Por qué esa prioridad y esa acción.")
    hechos_citados: list[str] = Field(description="Identificadores H1, H2... que sustentan el análisis.")
    informacion_reportada: list[str]
    contradicciones: list[str]
    informacion_faltante: list[str]
    tipo_accion: TipoAccion
    recomendacion: str = Field(description="Acción concreta para el analista.")
    destinatario_mensaje: Literal["cliente", "comercio", "repartidor", "equipo_pagos"] | None
    mensaje_sugerido: str | None
    nivel_confianza: float = Field(ge=0, le=1)


class RespuestaResumen(ContratoModelo):
    """Resumen operativo que redacta el modelo a partir de indicadores."""

    titular: str
    resumen: str
    prioridades: list[str] = Field(max_length=5)


class HechoVerificado(EsquemaApi):
    """Dato que Python leyó de la base de datos. El modelo no lo redacta."""

    id: str
    texto: str
    citado: bool = False


class ResultadoAnalisis(EsquemaApi):
    """Análisis validado que se guarda y se muestra."""

    codigo_orden: str | None
    hay_incidencia: bool
    tipo_incidencia: TipoIncidencia
    nivel_prioridad: NivelPrioridad
    resumen: str
    analisis: str
    justificacion: str
    informacion_verificada: list[HechoVerificado]
    informacion_reportada: list[str]
    contradicciones: list[str]
    informacion_faltante: list[str]
    advertencias: list[str]
    tipo_accion: TipoAccion
    recomendacion: str
    destinatario_mensaje: str | None
    mensaje_sugerido: str | None
    nivel_confianza: float
    requiere_revision_humana: bool = True
