"""Aviso a n8n de que se registró una incidencia."""

import logging

import httpx

from app.base_datos.conexion import registrar_accion
from app.configuracion import obtener_configuracion

registro = logging.getLogger("tizo_ops")


def avisar_nueva_incidencia(incidencia_id: str) -> None:
    """Llama al webhook de n8n en segundo plano.

    Si n8n no responde, la incidencia ya está guardada: el fallo queda en la
    bitácora y el flujo de seguimiento la recordará más tarde.
    """
    configuracion = obtener_configuracion()
    if not configuracion.n8n_url:
        registro.info("N8N_URL está vacía: no se avisa de la incidencia %s", incidencia_id)
        return
    try:
        httpx.post(
            configuracion.n8n_url, json={"idIncidencia": incidencia_id},
            headers={"X-Clave-Automatizacion": configuracion.n8n_clave_webhook}, timeout=15,
        ).raise_for_status()
    except httpx.HTTPError as error:
        registro.error("n8n no recibió la incidencia %s: %s", incidencia_id, error)
        registrar_accion(
            "aviso_n8n_fallido", origen="sistema", incidencia_id=incidencia_id,
            detalle={"motivo": type(error).__name__},
        )
