"""Puerta de entrada de los reportes de campo (sin base de datos)."""

from fastapi.testclient import TestClient

from pruebas.conftest import CLAVE_AUTOMATIZACION


def test_reportes_cerrados_sin_clave_o_sin_configurar(monkeypatch):
    from app.configuracion import obtener_configuracion
    from app.main import aplicacion

    monkeypatch.setattr(obtener_configuracion(), "usuario_reportes_id", "")
    cliente = TestClient(aplicacion)
    datos = {"descripcionOperador": "La orden TZ-1024 no llega."}
    ruta = "/api/automatizaciones/capturas"
    assert cliente.post(ruta, data=datos).status_code == 401
    assert cliente.post(ruta, data=datos, headers={"X-Clave-Automatizacion": CLAVE_AUTOMATIZACION}).status_code == 503
