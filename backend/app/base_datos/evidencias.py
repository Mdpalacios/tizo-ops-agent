"""Archivos de evidencia en el bucket privado de Supabase Storage."""

from datetime import UTC, datetime, timedelta

from app.base_datos.conexion import obtener_supabase
from app.configuracion import obtener_configuracion
from app.esquemas.gestion import Evidencia
from app.reglas.archivos import ArchivoValidado

SEGUNDOS_ENLACE = 600


def _bucket():
    """Acceso al bucket privado."""
    return obtener_supabase().storage.from_(obtener_configuracion().bucket_evidencias)


def guardar_evidencia(captura_id: str, tipo_archivo: str, archivo: ArchivoValidado) -> None:
    """Sube el archivo y guarda su referencia. Repetirlo no lo duplica."""
    ruta = f"{captura_id}/{tipo_archivo}.{archivo.extension}"
    _bucket().upload(ruta, archivo.contenido, {"content-type": archivo.tipo_mime, "upsert": "true"})
    obtener_supabase().table("archivos_evidencia").upsert({
        "captura_id": captura_id, "tipo_archivo": tipo_archivo, "ruta_almacenamiento": ruta,
        "tipo_mime": archivo.tipo_mime, "tamano_bytes": len(archivo.contenido),
    }, on_conflict="ruta_almacenamiento").execute()


def listar_evidencias(captura_id: str) -> list[Evidencia]:
    """Devuelve los archivos con enlaces que vencen en diez minutos."""
    filas = (
        obtener_supabase().table("archivos_evidencia").select("*")
        .eq("captura_id", captura_id).order("tipo_archivo", desc=True).execute().data
    )
    return [
        Evidencia(
            tipo_archivo=fila["tipo_archivo"], tipo_mime=fila["tipo_mime"], creado_en=fila["creado_en"],
            enlace_temporal=None if fila["eliminado_en"] else
            _bucket().create_signed_url(fila["ruta_almacenamiento"], SEGUNDOS_ENLACE)["signedURL"],
        )
        for fila in filas
    ]


def eliminar_evidencias_vencidas() -> int:
    """Aplica la política de retención. Conserva la referencia, no el archivo."""
    limite = datetime.now(UTC) - timedelta(days=obtener_configuracion().dias_retencion_evidencias)
    total = 0
    while True:
        filas = (
            obtener_supabase().table("archivos_evidencia").select("id, ruta_almacenamiento")
            .is_("eliminado_en", "null").lt("creado_en", limite.isoformat()).limit(100).execute().data
        )
        if not filas:
            return total
        _bucket().remove([fila["ruta_almacenamiento"] for fila in filas])
        obtener_supabase().table("archivos_evidencia").update(
            {"eliminado_en": datetime.now(UTC).isoformat()}
        ).in_("id", [fila["id"] for fila in filas]).execute()
        total += len(filas)
