"""Doble de Claude para pruebas automáticas. No se usa en la aplicación.

Es un servidor HTTP con la misma forma que la API de Claude y respuestas
fijas. Permite probar todo el recorrido sin costo ni conexión. No mide la
calidad de la IA: para eso está evaluar_agente.py, que usa Claude de verdad.
"""

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

VISION = {
    "tipo_documento": "comprobante_pago", "es_legible": True,
    "texto_extraido": "COMPROBANTE Orden TZ-1026 Total Q 358.75 Ref DEMO-PAG-9999",
    "codigos_orden_visibles": ["TZ-1026"], "monto_visible": "358.75", "moneda_visible": "GTQ",
    "fecha_visible": None, "referencia_visible": "DEMO-PAG-9999", "comercio_visible": None,
    "descripcion_visual": "Comprobante impreso sobre una mesa.", "confianza": 0.93,
}
ANALISIS = {
    "hay_incidencia": True, "tipo_incidencia": "pago_inconsistente", "nivel_prioridad": "media",
    "resumen": "El comprobante no coincide con el registro de pagos.",
    "analisis": "El registro muestra la transacción pendiente y otro monto.",
    "justificacion": "Hay una diferencia de monto y de referencia que debe revisarse.",
    "hechos_citados": ["H5", "H6", "H99"], "informacion_reportada": ["El cliente dice que ya pagó."],
    "contradicciones": [], "informacion_faltante": ["Confirmación del equipo de pagos."],
    "tipo_accion": "escalar_a_pagos",
    "recomendacion": "Pide al equipo de pagos que revise la transacción.",
    "destinatario_mensaje": "equipo_pagos", "mensaje_sugerido": "¿Pueden revisar esta transacción?",
    "nivel_confianza": 0.82,
}
RESUMEN = {"titular": "Hay órdenes con retraso.", "resumen": "Revisa primero las urgentes.", "prioridades": ["TZ-1025"]}


class DobleClaude:
    """Servidor local cuyas respuestas puede cambiar cada prueba."""

    def __init__(self) -> None:
        self.restablecer()
        doble = self

        class Manejador(BaseHTTPRequestHandler):
            """Atiende la ruta de mensajes, la única que usa el backend."""

            def do_POST(self) -> None:
                cuerpo = self.rfile.read(int(self.headers["Content-Length"]))
                datos = json.dumps(doble.responder(json.loads(cuerpo))).encode()
                self.send_response(doble.codigo_http)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(datos)))
                self.end_headers()
                self.wfile.write(datos)

            def log_message(self, *_: Any) -> None:
                """Silencia el registro del servidor."""

        self._servidor = ThreadingHTTPServer(("127.0.0.1", 0), Manejador)
        threading.Thread(target=self._servidor.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self._servidor.server_port}"

    def restablecer(self) -> None:
        """Vuelve a las respuestas iniciales."""
        self.codigo_http = 200
        self.motivo = "end_turn"
        self.vision, self.resumen = dict(VISION), dict(RESUMEN)
        self.analisis: list[dict] = [dict(ANALISIS)]
        self.solicitudes: list[dict] = []

    def responder(self, solicitud: dict) -> dict:
        """Elige la respuesta según los campos del esquema que pidió el backend."""
        self.solicitudes.append(solicitud)
        campos = solicitud["output_config"].get("format", {}).get("schema", {}).get("properties", {})
        if "texto_extraido" in campos:
            texto = json.dumps(self.vision)
        elif "tipo_accion" in campos:
            siguiente = self.analisis.pop(0) if len(self.analisis) > 1 else self.analisis[0]
            texto = json.dumps(siguiente)
        elif "titular" in campos:
            texto = json.dumps(self.resumen)
        elif isinstance(solicitud["messages"][-1]["content"], list):
            texto = "La orden TZ-1024 no tiene repartidor asignado."
        else:
            return self._envolver({
                "type": "tool_use", "id": "toolu_1", "name": "consultar_orden",
                "input": {"codigo_orden": "TZ-1024"},
            }, "tool_use")
        return self._envolver({"type": "text", "text": texto}, self.motivo)

    @staticmethod
    def _envolver(bloque: dict, motivo: str) -> dict:
        """Estructura mínima de un mensaje de Claude."""
        return {
            "id": "msg_1", "type": "message", "role": "assistant", "model": "doble", "content": [bloque],
            "stop_reason": motivo, "stop_sequence": None, "usage": {"input_tokens": 1, "output_tokens": 1},
        }
