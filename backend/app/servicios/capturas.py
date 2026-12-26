"""Recepción de fotografías y descripciones escritas.

Una captura todavía no es una incidencia: es una entrada ya leída que la
persona revisa y corrige antes de pedir el análisis.
"""

import hashlib
from datetime import UTC, datetime, timedelta
from typing import Any

from postgrest.exceptions import APIError

from app.agentes.contexto import ZONA_OPERACION
from app.base_datos.conexion import obtener_supabase
from app.base_datos.evidencias import guardar_evidencia
from app.errores import ErrorOperativo, NoEncontrado
from app.esquemas.gestion import Captura
from app.reglas.archivos import ArchivoValidado
from app.reglas.codigos import exigir_codigo_valido, extraer_codigos, ocultar_tarjetas
from app.servicios.ordenes import buscar_orden
from app.vision.lector import leer_fotografia

# Más que la lectura más lenta posible.
ESPERA_MAXIMA = timedelta(minutes=5)


def _calcular_huella(fotografia: ArchivoValidado | None, codigo: str | None, descripcion: str | None) -> str:
    """Identifica el contenido enviado, para reconocer repeticiones."""
    huella = hashlib.sha256()
    for parte in (
        fotografia.contenido if fotografia else b"", (codigo or "").encode(), (descripcion or "").encode(),
        # El mismo texto otro día es un caso nuevo, no un envío repetido.
        datetime.now(ZONA_OPERACION).date().isoformat().encode(),
    ):
        # Cada parte se resume por separado para que no se confundan entre sí.
        huella.update(hashlib.sha256(parte).digest())
    return huella.hexdigest()


def convertir_captura(fila: dict[str, Any], repetida: bool = False) -> Captura:
    """Adapta la fila de la base de datos a la API."""
    foto = fila.get("datos_fotografia") or {}
    codigos = extraer_codigos(fila["descripcion_operador"], *foto.get("codigos_orden_visibles", []))
    incidencia = fila.get("incidencia")
    if isinstance(incidencia, list):
        incidencia = incidencia[0] if incidencia else None
    return Captura(
        id=fila["id"], tipo_captura=fila["tipo_captura"], estado_captura=fila["estado_captura"],
        codigo_orden_detectado=fila["codigo_orden_detectado"],
        codigos_en_conflicto=codigos if len(codigos) > 1 else [],
        descripcion_operador=fila["descripcion_operador"],
        datos_fotografia=fila["datos_fotografia"], repetida=repetida,
        id_incidencia=incidencia["id"] if incidencia else None,
        creado_en=fila.get("creado_en"),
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


def listar_reportes(usuario_id: str) -> list[Captura]:
    """Reportes de campo de la última semana que todavía no son incidencias."""
    if not usuario_id:
        return []
    # shortcut: no hay «descartar»; un reporte sin incidencia sale de la lista a los 7 días.
    desde = (datetime.now(UTC) - timedelta(days=7)).isoformat()
    filas = (
        obtener_supabase().table("capturas_operativas").select("*, incidencia:incidencias(id)")
        .eq("usuario_id", usuario_id).eq("estado_captura", "procesada").gte("creado_en", desde)
        .order("creado_en", desc=True).limit(100).execute().data
    )
    return [captura for captura in map(convertir_captura, filas) if captura.id_incidencia is None]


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
    # Un intento anterior falló o quedó a medias (servidor reiniciado): se toma
    # de nuevo, pero solo una solicitud a la vez.
    ahora = datetime.now(UTC)
    limite = (ahora - ESPERA_MAXIMA).strftime("%Y-%m-%dT%H:%M:%SZ")
    retomada = (
        obtener_supabase().table("capturas_operativas")
        .update({"estado_captura": "procesando", "detalle_error": None, "procesando_desde": ahora.isoformat()})
        .eq("id", fila["id"])
        .or_(f"estado_captura.eq.error,and(estado_captura.eq.procesando,procesando_desde.lt.{limite})")
        .execute().data
    )
    if not retomada:
        raise ErrorOperativo("Esta captura ya se está procesando. Espera unos segundos.", 409)
    return retomada[0], False


def procesar_captura(
    usuario_id: str, *, fotografia: ArchivoValidado | None = None,
    codigo_orden: str | None = None, descripcion: str | None = None,
) -> Captura:
    """Guarda la captura, lee la fotografía e identifica la orden."""
    descripcion = ocultar_tarjetas((descripcion or "").strip()) or None
    if not (fotografia or descripcion):
        raise ErrorOperativo("Agrega una fotografía o describe lo que sucede.")
    codigo_escrito = exigir_codigo_valido(codigo_orden)
    tipo_captura = "mixta" if fotografia and descripcion else "fotografia" if fotografia else "texto"
    fila, repetida = _reservar_captura({
        "usuario_id": usuario_id, "tipo_captura": tipo_captura, "descripcion_operador": descripcion,
        "huella_contenido": _calcular_huella(fotografia, codigo_orden, descripcion),
    })
    if repetida:
        return convertir_captura(fila, repetida=True)

    lectura = None
    try:
        if fotografia:
            guardar_evidencia(fila["id"], "fotografia", fotografia)
            lectura = leer_fotografia(fotografia)
        # Manda el código escrito; después la descripción y al final la foto.
        detectados = extraer_codigos(descripcion, *(lectura.codigos_orden_visibles if lectura else []))
        codigo = codigo_escrito or (detectados[0] if detectados else None)
        orden = buscar_orden(codigo)
        guardada = obtener_supabase().table("capturas_operativas").update({
            "estado_captura": "procesada", "codigo_orden_detectado": codigo,
            "orden_id": orden.id if orden else None,
            "datos_fotografia": lectura.model_dump(mode="json") if lectura else None,
        }).eq("id", fila["id"]).execute().data[0]
    except Exception as error:
        mensaje = error.mensaje if isinstance(error, ErrorOperativo) else type(error).__name__
        obtener_supabase().table("capturas_operativas").update(
            {"estado_captura": "error", "detalle_error": mensaje}
        ).eq("id", fila["id"]).execute()
        raise
    return convertir_captura(guardada)
