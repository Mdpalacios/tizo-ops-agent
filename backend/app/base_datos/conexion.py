"""Conexión con Supabase usando la clave de servidor."""

import logging
from collections.abc import Callable
from functools import lru_cache
from typing import Any

import httpx
from postgrest.exceptions import APIError
from supabase import Client, ClientOptions, create_client

from app.configuracion import obtener_configuracion
from app.errores import ErrorOperativo

registro = logging.getLogger("tizo_ops")


@lru_cache
def obtener_supabase() -> Client:
    """Cliente compartido.

    Se usa HTTP/1.1 porque FastAPI atiende cada solicitud en un hilo distinto
    y una conexión HTTP/2 compartida entre hilos no es segura.
    """
    configuracion = obtener_configuracion()
    return create_client(
        configuracion.supabase_url, configuracion.supabase_clave_servidor,
        ClientOptions(httpx_client=httpx.Client(http2=False, timeout=20, follow_redirects=True)),
    )


def leer_todo(crear_consulta: Callable[[], Any], tamano: int = 1000) -> list[dict[str, Any]]:
    """Lee todas las filas por páginas: PostgREST limita cada respuesta.

    «crear_consulta» devuelve una consulta nueva y ordenada de forma estable.
    """
    filas: list[dict[str, Any]] = []
    while True:
        # Se avanza por lo recibido: el servidor puede devolver menos que «tamano».
        pagina = crear_consulta().range(len(filas), len(filas) + tamano - 1).execute().data
        if not pagina:
            return filas
        filas += pagina


def ejecutar_funcion(nombre: str, parametros: dict[str, Any]) -> Any:
    """Llama a una función SQL y traduce sus errores conocidos."""
    try:
        return obtener_supabase().rpc(nombre, parametros).execute().data
    except APIError as error:
        if error.code == "P0002":
            raise ErrorOperativo(error.message or "El registro no existe.", 404) from error
        if error.code == "23505":
            raise ErrorOperativo(error.message or "La operación ya se había realizado.", 409) from error
        raise


def registrar_accion(
    tipo_accion: str, *, origen: str, usuario_id: str | None = None,
    incidencia_id: str | None = None, orden_id: str | None = None, detalle: dict[str, Any] | None = None,
) -> None:
    """Agrega una entrada a la bitácora de auditoría."""
    obtener_supabase().table("registro_acciones").insert({
        "tipo_accion": tipo_accion, "origen": origen, "usuario_id": usuario_id,
        "incidencia_id": incidencia_id, "orden_id": orden_id, "detalle": detalle or {},
    }).execute()
