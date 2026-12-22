"""Endpoints de captura: fotografía, voz y combinación de ambas."""

from typing import Annotated

from fastapi import APIRouter, File, Form, UploadFile

from app.esquemas.gestion import Captura
from app.reglas.archivos import (
    MAXIMO_BYTES_AUDIO, MAXIMO_BYTES_FOTOGRAFIA, ArchivoValidado, preparar_audio, preparar_fotografia,
)
from app.seguridad import Analista
from app.servicios.capturas import procesar_captura

enrutador = APIRouter(prefix="/api/capturas", tags=["Capturas"])

CodigoOrden = Annotated[str | None, Form(alias="codigoOrden", max_length=20)]
Nota = Annotated[str | None, Form(alias="descripcionOperador", max_length=2000)]


def _leer_fotografia(archivo: UploadFile) -> ArchivoValidado:
    """Lee como máximo un byte más del límite: basta para detectar el exceso."""
    return preparar_fotografia(archivo.file.read(MAXIMO_BYTES_FOTOGRAFIA + 1))


def _leer_audio(archivo: UploadFile) -> ArchivoValidado:
    """Igual que la fotografía, con el límite de audio."""
    return preparar_audio(archivo.file.read(MAXIMO_BYTES_AUDIO + 1))


@enrutador.post("/fotografia")
def capturar_fotografia(
    analista: Analista, fotografia: Annotated[UploadFile, File()],
    codigo_orden: CodigoOrden = None, nota: Nota = None,
) -> Captura:
    """Guarda y lee una fotografía."""
    return procesar_captura(
        analista.id, "fotografia", fotografia=_leer_fotografia(fotografia), codigo_orden=codigo_orden, nota=nota
    )


@enrutador.post("/voz")
def capturar_voz(
    analista: Analista, audio: Annotated[UploadFile, File()],
    codigo_orden: CodigoOrden = None, nota: Nota = None,
) -> Captura:
    """Guarda y transcribe un dictado."""
    return procesar_captura(
        analista.id, "voz", audio=_leer_audio(audio), codigo_orden=codigo_orden, nota=nota
    )


@enrutador.post("/mixta")
def capturar_mixta(
    analista: Analista, fotografia: Annotated[UploadFile, File()], audio: Annotated[UploadFile, File()],
    codigo_orden: CodigoOrden = None, nota: Nota = None,
) -> Captura:
    """Procesa fotografía y dictado como un mismo caso."""
    return procesar_captura(
        analista.id, "mixta", fotografia=_leer_fotografia(fotografia), audio=_leer_audio(audio),
        codigo_orden=codigo_orden, nota=nota,
    )
