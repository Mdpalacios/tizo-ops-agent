"""Punto de entrada de la API de Tizo Ops Agent."""

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import agente, automatizaciones, capturas, operacion
from app.configuracion import obtener_configuracion
from app.errores import registrar_manejadores

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
# httpx registra cada URL, incluidos los códigos consultados: solo interesan sus fallos.
logging.getLogger("httpx").setLevel(logging.WARNING)

configuracion = obtener_configuracion()
en_produccion = configuracion.entorno == "produccion"

aplicacion = FastAPI(
    title=f"{configuracion.nombre_aplicacion} API",
    description="Agente de inteligencia artificial para Operaciones de Tizo.",
    version="1.0.0",
    # La documentación interactiva solo se publica fuera de producción.
    docs_url=None if en_produccion else "/docs",
    redoc_url=None,
    openapi_url=None if en_produccion else "/openapi.json",
)

registrar_manejadores(aplicacion)

# CORS se agrega al final para que envuelva también las respuestas de error.
aplicacion.add_middleware(
    CORSMiddleware,
    allow_origins=configuracion.lista_origenes,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Authorization", "Content-Type"],
    max_age=3600,
)

for modulo in (operacion, capturas, agente, automatizaciones):
    aplicacion.include_router(modulo.enrutador)


@aplicacion.get("/api/salud", tags=["Servicio"])
def verificar_servicio() -> dict[str, str]:
    """Indica que el servicio responde. Render lo usa como control de salud."""
    return {"estado": "operativo", "aplicacion": configuracion.nombre_aplicacion}
