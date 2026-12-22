"""Indicadores del panel, reportes y notificaciones."""

import json
from collections import Counter
from datetime import UTC, datetime

from app.agentes.cliente_openai import pedir_estructurado
from app.agentes.instrucciones import INSTRUCCIONES_RESUMEN
from app.base_datos.conexion import obtener_supabase, registrar_accion
from app.configuracion import obtener_configuracion
from app.esquemas.gestion import Indicadores, Notificacion, ReporteOperativo
from app.esquemas.ia import RespuestaResumen
from app.servicios.incidencias import listar_incidencias
from app.servicios.ordenes import contar_por_estado, listar_ordenes

MAXIMO_URGENTES = 5


def _ultimo_reporte() -> ReporteOperativo | None:
    """Reporte más reciente guardado por n8n."""
    filas = (
        obtener_supabase().table("reportes_operativos").select("*")
        .order("creado_en", desc=True).limit(1).execute().data
    )
    return ReporteOperativo(**filas[0]) if filas else None


def calcular_indicadores() -> Indicadores:
    """Cuenta órdenes, alertas, incidencias y decisiones pendientes."""
    ordenes = listar_ordenes(solo_activas=True)
    abiertas = listar_incidencias(solo_abiertas=True)
    pendientes = (
        obtener_supabase().table("recomendaciones").select("id", count="exact", head=True)
        .eq("estado_recomendacion", "pendiente").execute().count
    )
    return Indicadores(
        ordenes_activas=len(ordenes),
        ordenes_con_alerta=sum(1 for orden in ordenes if orden.alertas),
        incidencias_abiertas=len(abiertas), recomendaciones_pendientes=pendientes or 0,
        ordenes_por_estado=contar_por_estado(ordenes),
        incidencias_por_prioridad=dict(Counter(i.nivel_prioridad for i in abiertas)),
        incidencias_por_tipo=dict(Counter(i.tipo_incidencia for i in abiertas)),
        incidencias_urgentes=abiertas[:MAXIMO_URGENTES], ultimo_reporte=_ultimo_reporte(),
    )


def generar_reporte() -> ReporteOperativo:
    """Redacta el resumen operativo con IA, lo guarda y avisa en la aplicación."""
    indicadores = calcular_indicadores()
    datos = indicadores.model_dump(mode="json", exclude={"ultimo_reporte"})
    modelo = obtener_configuracion().openai_modelo_texto
    resumen = pedir_estructurado(
        modelo, INSTRUCCIONES_RESUMEN, json.dumps(datos, ensure_ascii=False), RespuestaResumen
    )
    supabase = obtener_supabase()
    fila = supabase.table("reportes_operativos").insert({
        **resumen.model_dump(), "indicadores": datos, "modelo_utilizado": modelo,
    }).execute().data[0]
    supabase.table("notificaciones").insert({
        "tipo_notificacion": "resumen_operativo", "titulo": "Resumen operativo listo",
        "mensaje": resumen.titular,
    }).execute()
    registrar_accion("resumen_generado", origen="n8n", detalle={"titular": resumen.titular})
    return ReporteOperativo(**fila)


def listar_notificaciones() -> list[Notificacion]:
    """Avisos recientes de n8n."""
    filas = (
        obtener_supabase().table("notificaciones").select("*")
        .order("creada_en", desc=True).limit(30).execute().data
    )
    return [Notificacion(**{**fila, "id_incidencia": fila["incidencia_id"]}) for fila in filas]


def marcar_notificaciones_leidas() -> None:
    """Marca como leídos todos los avisos pendientes."""
    obtener_supabase().table("notificaciones").update(
        {"leida_en": datetime.now(UTC).isoformat()}
    ).is_("leida_en", "null").execute()
