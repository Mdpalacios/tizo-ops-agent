"""Análisis operativo: de una captura, una orden o una incidencia."""

from datetime import UTC, datetime

from app.agentes.analista import analizar_caso
from app.agentes.contexto import construir_contexto
from app.agentes.instrucciones import VERSION_INSTRUCCIONES
from app.base_datos.conexion import ejecutar_funcion, obtener_supabase, registrar_accion
from app.configuracion import obtener_configuracion
from app.errores import ErrorOperativo
from app.esquemas.gestion import Analisis, SolicitudAnalisis
from app.esquemas.ia import RespuestaVision
from app.modelos.catalogos import ESTADOS_ABIERTOS
from app.reglas.codigos import normalizar_codigo, ocultar_tarjetas
from app.servicios.capturas import obtener_captura
from app.servicios.incidencias import convertir_analisis, listar_incidencias, obtener_incidencia
from app.servicios.ordenes import buscar_orden


def _aplicar_correcciones(solicitud: SolicitudAnalisis, captura: dict) -> dict:
    """Guarda lo que la persona corrigió en la captura antes de analizarla."""
    cambios: dict[str, str | None] = {}
    if solicitud.transcripcion_corregida is not None:
        cambios["transcripcion_voz"] = ocultar_tarjetas(solicitud.transcripcion_corregida.strip()) or None
    if solicitud.descripcion_operador is not None:
        cambios["descripcion_operador"] = ocultar_tarjetas(solicitud.descripcion_operador.strip()) or None
    if solicitud.codigo_orden is not None:
        cambios["codigo_orden_detectado"] = normalizar_codigo(solicitud.codigo_orden)
        orden = buscar_orden(solicitud.codigo_orden)
        cambios["orden_id"] = orden.id if orden else None
    if cambios:
        obtener_supabase().table("capturas_operativas").update(cambios).eq("id", captura["id"]).execute()
    return {**captura, **cambios}


def ejecutar_analisis(solicitud: SolicitudAnalisis, usuario_id: str) -> Analisis:
    """Construye el contexto, consulta a la IA y guarda el resultado."""
    captura: dict = {}
    codigo = solicitud.codigo_orden
    descripcion = solicitud.descripcion_operador

    if solicitud.id_incidencia:
        incidencia = obtener_incidencia(solicitud.id_incidencia)
        if incidencia.estado_incidencia not in ESTADOS_ABIERTOS:
            raise ErrorOperativo("La incidencia ya está cerrada.", 409)
        codigo = incidencia.codigo_orden
    elif solicitud.id_captura:
        captura = obtener_captura(solicitud.id_captura)
        if captura["estado_captura"] != "procesada":
            raise ErrorOperativo("La captura todavía no se ha procesado.", 409)
        captura = _aplicar_correcciones(solicitud, captura)
        codigo, descripcion = captura["codigo_orden_detectado"], captura["descripcion_operador"]

    if codigo and normalizar_codigo(codigo) is None:
        raise ErrorOperativo("El código de orden debe tener la forma TZ-1024.")
    orden = buscar_orden(codigo)
    if orden is None and not (captura or solicitud.id_incidencia):
        raise ErrorOperativo(f"No existe una orden con el código {codigo}.", 404)

    abiertas = [
        f"{i.tipo_incidencia}, prioridad {i.nivel_prioridad}, estado {i.estado_incidencia}."
        for i in listar_incidencias(solo_abiertas=True, orden_id=orden.id)
    ] if orden else []
    foto = captura.get("datos_fotografia")
    contexto = construir_contexto(
        orden, abiertas, datetime.now(UTC), codigo_solicitado=normalizar_codigo(codigo),
        transcripcion=captura.get("transcripcion_voz"), descripcion=descripcion,
        fotografia=RespuestaVision.model_validate(foto) if foto else None,
    )
    resultado = analizar_caso(contexto)

    fila = obtener_supabase().table("analisis_ia").insert({
        "captura_id": captura.get("id"), "orden_id": orden.id if orden else None,
        "solicitado_por": usuario_id, "resumen_analisis": resultado.resumen,
        "justificacion": resultado.justificacion, "nivel_confianza": resultado.nivel_confianza,
        "modelo_utilizado": obtener_configuracion().openai_modelo_texto,
        "version_instrucciones": VERSION_INSTRUCCIONES,
        "requiere_revision": resultado.requiere_revision_humana,
        "resultado_validado": resultado.model_dump(mode="json"),
        "contexto_enviado": contexto.para_modelo(),
    }).execute().data[0]
    if solicitud.id_incidencia:
        # La incidencia ya existe: la recomendación queda lista para decidir.
        ejecutar_funcion("vincular_analisis", {
            "p_analisis_id": fila["id"], "p_incidencia_id": solicitud.id_incidencia,
        })
        fila["incidencia_id"] = solicitud.id_incidencia
    registrar_accion(
        "analisis_generado", origen="persona", usuario_id=usuario_id,
        incidencia_id=solicitud.id_incidencia, orden_id=orden.id if orden else None,
        detalle={"resumen": resultado.resumen, "modelo": fila["modelo_utilizado"]},
    )
    return convertir_analisis(fila)
