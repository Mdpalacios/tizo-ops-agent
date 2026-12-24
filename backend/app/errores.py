"""Errores de negocio con un mensaje comprensible para la persona usuaria."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

registro = logging.getLogger("tizo_ops")


class ErrorOperativo(Exception):
    """Error esperado. Su mensaje se muestra tal cual en la interfaz."""

    def __init__(self, mensaje: str, codigo_http: int = 400) -> None:
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.codigo_http = codigo_http


class NoEncontrado(ErrorOperativo):
    """El registro pedido no existe."""

    def __init__(self, mensaje: str) -> None:
        super().__init__(mensaje, 404)


class ServicioIaNoDisponible(ErrorOperativo):
    """Gemini no respondió o devolvió un resultado que no se puede usar."""

    def __init__(self, mensaje: str) -> None:
        super().__init__(mensaje, 502)


def registrar_manejadores(aplicacion: FastAPI) -> None:
    """Convierte los errores en respuestas JSON con el campo «mensaje»."""

    @aplicacion.exception_handler(ErrorOperativo)
    async def manejar_error_operativo(_: Request, error: ErrorOperativo) -> JSONResponse:
        return JSONResponse({"mensaje": error.mensaje}, status_code=error.codigo_http)

    @aplicacion.exception_handler(RequestValidationError)
    async def manejar_datos_invalidos(_: Request, error: RequestValidationError) -> JSONResponse:
        campos = sorted({str(detalle["loc"][-1]) for detalle in error.errors()})
        return JSONResponse(
            {"mensaje": f"Revisa los datos enviados: {', '.join(campos)}."}, status_code=422
        )

    # Los errores inesperados se responden desde un middleware interior a CORS;
    # de otro modo el navegador ocultaría el mensaje por falta de cabeceras.
    @aplicacion.middleware("http")
    async def capturar_error_inesperado(solicitud: Request, continuar):
        try:
            return await continuar(solicitud)
        except Exception:
            registro.exception("Error inesperado en %s %s", solicitud.method, solicitud.url.path)
            return JSONResponse(
                {"mensaje": "Ocurrió un error inesperado. Intenta de nuevo en unos segundos."},
                status_code=500,
            )
