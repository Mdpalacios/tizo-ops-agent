"""Endpoint de captura: fotografía, descripción escrita o ambas."""

from typing import Annotated

from fastapi import APIRouter, File, Form, UploadFile

from app.configuracion import obtener_configuracion
from app.esquemas.gestion import Captura
from app.reglas.archivos import MAXIMO_BYTES_FOTOGRAFIA, preparar_fotografia
from app.seguridad import AnalistaIa, Persona
from app.servicios.capturas import listar_reportes, procesar_captura

enrutador = APIRouter(prefix="/api/capturas", tags=["Capturas"])


@enrutador.get("/reportes")
def consultar_reportes(_: Persona) -> list[Captura]:
    """Reportes de campo por revisar."""
    return listar_reportes(obtener_configuracion().usuario_reportes_id)


@enrutador.post("")
def capturar(
    analista: AnalistaIa,
    fotografia: Annotated[UploadFile | None, File()] = None,
    codigo_orden: Annotated[str | None, Form(alias="codigoOrden", max_length=20)] = None,
    descripcion: Annotated[str | None, Form(alias="descripcionOperador", max_length=2000)] = None,
) -> Captura:
    """Guarda la captura y lee la fotografía, si la hay."""
    # Un byte más del límite basta para detectar el exceso.
    imagen = preparar_fotografia(fotografia.file.read(MAXIMO_BYTES_FOTOGRAFIA + 1)) if fotografia else None
    return procesar_captura(analista.id, fotografia=imagen, codigo_orden=codigo_orden, descripcion=descripcion)
