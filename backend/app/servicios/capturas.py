"""Recepción de fotografías y dictados.

Una captura todavía no es una incidencia: es una entrada ya leída que la
persona revisa y corrige antes de pedir el análisis.
"""

import hashlib
import logging
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from postgrest.exceptions import APIError

from app.audio.transcriptor import transcribir_dictado
from app.base_datos.conexion import obtener_supabase
from app.base_datos.evidencias import guardar_evidencia
from app.errores import ErrorOperativo, NoEncontrado
from app.esquemas.gestion import Captura
from app.reglas.archivos import ArchivoValidado
from app.reglas.codigos import extraer_codigos, normalizar_codigo, ocultar_tarjetas
from app.servicios.ordenes import buscar_orden
from app.vision.lector import leer_fotografia

registro = logging.getLogger("tizo_ops")


def _calcular_huella(
    fotografia: ArchivoValidado | None, audio: ArchivoValidado | None, codigo: str | None, nota: str | None
) -> str:
    """Identifica el contenido enviado, para reconocer repeticiones."""
    huella = hashlib.sha256()
    for parte in (
        fotografia.contenido if fotografia else b"", audio.contenido if audio else b"",
        (codigo or "").encode(), (nota or "").encode(),
    ):
        # Cada parte se resume por separado para que no se confundan entre sí.
        huella.update(hashlib.sha256(parte).digest())
    return huella.hexdigest()


def convertir_captura(fila: dict[str, Any], repetida: bool = False) -> Captura:
    """Adapta la fila de la base de datos a la API."""
    foto = fila.get("datos_fotografia") or {}
    codigos = extraer_codigos(fila.get("transcripcion_voz"), *foto.get("codigos_orden_visibles", []))
    incidencia = fila.get("incidencia")
    if isinstance(incidencia, list):
        incidencia = incidencia[0] if incidencia else None
    return Captura(
        id=fila["id"], tipo_captura=fila["tipo_captura"], estado_captura=fila["estado_captura"],
        codigo_orden_detectado=fila["codigo_orden_detectado"],
        codigos_en_conflicto=codigos if len(codigos) > 1 else [],
        descripcion_operador=fila["descripcion_operador"], transcripcion_voz=fila["transcripcion_voz"],
        datos_fotografia=fila["datos_fotografia"], repetida=repetida,
        id_incidencia=incidencia["id"] if incidencia else None,
    )


def obtener_captura(captura_id: str) -> dict[str, Any]:
    """Lee una captura junto con la incidencia que originó, si existe."""
    filas = (
        obtener_supabase().table("capturas_operativas").select("*, incidencia:incidencias(id)")
        .eq("id", captura_id).execute().data
    )
    if not filas:
        raise NoEncontrado("La captura no existe.")
    return filas[0]


def _reservar_captura(datos: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    """Crea la captura o recupera la que ya existe con el mismo contenido.

    La restricción única de la base de datos decide: aunque lleguen dos
    envíos a la vez, solo uno se procesa.
    """
    tabla = obtener_supabase().table("capturas_operativas")
    try:
        return tabla.insert(datos).execute().data[0], False
    except APIError as error:
        if error.code != "23505":
            raise
    fila = (
        obtener_supabase().table("capturas_operativas").select("id, estado_captura")
        .eq("usuario_id", datos["usuario_id"]).eq("huella_contenido", datos["huella_contenido"])
        .single().execute().data
    )
    if fila["estado_captura"] == "procesada":
        return obtener_captura(fila["id"]), True
    # Un intento anterior falló: se toma de nuevo, pero solo una solicitud a la vez.
    retomada = (
        obtener_supabase().table("capturas_operativas")
        .update({"estado_captura": "procesando", "detalle_error": None})
        .eq("id", fila["id"]).eq("estado_captura", "error").execute().data
    )
    if not retomada:
        raise ErrorOperativo("Esta captura ya se está procesando. Espera unos segundos.", 409)
    return retomada[0], False


def procesar_captura(
    usuario_id: str, tipo_captura: str, *, fotografia: ArchivoValidado | None = None,
    audio: ArchivoValidado | None = None, codigo_orden: str | None = None, nota: str | None = None,
) -> Captura:
    """Guarda las evidencias, lee la fotografía y transcribe el dictado."""
    nota = ocultar_tarjetas(nota.strip()) if nota and nota.strip() else None
    fila, repetida = _reservar_captura({
        "usuario_id": usuario_id, "tipo_captura": tipo_captura, "descripcion_operador": nota,
        "huella_contenido": _calcular_huella(fotografia, audio, codigo_orden, nota),
    })
    if repetida:
        return convertir_captura(fila, repetida=True)

    try:
        if fotografia:
            guardar_evidencia(fila["id"], "fotografia", fotografia)
        if audio:
            guardar_evidencia(fila["id"], "audio", audio)
        # Imagen y audio se procesan a la vez para reducir la espera.
        with ThreadPoolExecutor(max_workers=2) as ejecutor:
            tarea_foto = ejecutor.submit(leer_fotografia, fotografia) if fotografia else None
            tarea_audio = ejecutor.submit(transcribir_dictado, audio) if audio else None
            lectura = tarea_foto.result() if tarea_foto else None
            transcripcion = tarea_audio.result() if tarea_audio else None
    except Exception as error:
        mensaje = error.mensaje if isinstance(error, ErrorOperativo) else type(error).__name__
        obtener_supabase().table("capturas_operativas").update(
            {"estado_captura": "error", "detalle_error": mensaje}
        ).eq("id", fila["id"]).execute()
        raise

    # Manda lo que escribió la persona; después el dictado y al final la foto.
    detectados = extraer_codigos(transcripcion, nota, *(lectura.codigos_orden_visibles if lectura else []))
    codigo = normalizar_codigo(codigo_orden) or (detectados[0] if detectados else None)
    orden = buscar_orden(codigo)
    guardada = obtener_supabase().table("capturas_operativas").update({
        "estado_captura": "procesada", "codigo_orden_detectado": codigo,
        "orden_id": orden.id if orden else None, "transcripcion_voz": transcripcion,
        "datos_fotografia": lectura.model_dump(mode="json") if lectura else None,
    }).eq("id", fila["id"]).execute().data[0]
    return convertir_captura(guardada)
