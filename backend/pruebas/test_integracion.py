"""Recorrido completo contra un Supabase local y un doble de Gemini."""

import os

import httpx
import pytest

from app.configuracion import obtener_configuracion
from pruebas.conftest import CLAVE_AUTOMATIZACION
from pruebas.doble_gemini import ANALISIS

DESCRIPCION = "La orden TZ 1026. El cliente dice que ya pagó."
N8N = {"X-Clave-Automatizacion": CLAVE_AUTOMATIZACION}


def capturar(api, cabecera, foto_jpg, descripcion=DESCRIPCION):
    """Envía fotografía y descripción."""
    return api.post(
        "/api/capturas", headers=cabecera, data={"descripcionOperador": descripcion},
        files={"fotografia": ("f.jpg", foto_jpg, "image/jpeg")},
    )


def registrar_caso(api, analista, foto_jpg) -> dict:
    """Captura, analiza y confirma. Devuelve la incidencia."""
    captura = capturar(api, analista, foto_jpg).json()
    analisis = api.post("/api/agente/analizar", headers=analista, json={"idCaptura": captura["id"]}).json()
    respuesta = api.post("/api/incidencias", headers=analista, json={
        "idAnalisis": analisis["id"], "tipoIncidencia": "pago_inconsistente", "nivelPrioridad": "alta",
        "descripcion": analisis["resultado"]["resumen"],
    })
    assert respuesta.status_code == 201
    return respuesta.json()


def test_recorrido_completo(api, doble, analista, foto_jpg):
    captura = capturar(api, analista, foto_jpg).json()
    assert captura["codigoOrdenDetectado"] == "TZ-1026"
    assert captura["repetida"] is False

    # El mismo contenido no se procesa dos veces.
    llamadas = len(doble.solicitudes)
    repetida = capturar(api, analista, foto_jpg).json()
    assert repetida["repetida"] is True and repetida["id"] == captura["id"]
    assert len(doble.solicitudes) == llamadas

    analisis = api.post("/api/agente/analizar", headers=analista, json={"idCaptura": captura["id"]}).json()
    resultado = analisis["resultado"]
    assert resultado["codigoOrden"] == "TZ-1026"
    assert len(resultado["contradicciones"]) == 2  # monto y referencia
    assert resultado["requiereRevisionHumana"] is True

    # Antes de confirmar no existe ninguna incidencia.
    assert api.get("/api/incidencias", headers=analista).json() == []
    datos = {
        "idAnalisis": analisis["id"], "tipoIncidencia": "pago_inconsistente", "nivelPrioridad": "alta",
        "descripcion": "El comprobante no coincide.",
    }
    incidencia = api.post("/api/incidencias", headers=analista, json=datos).json()
    assert api.post("/api/incidencias", headers=analista, json=datos).json()["id"] == incidencia["id"]
    assert len(api.get("/api/incidencias", headers=analista).json()) == 1

    detalle = api.get(f"/api/incidencias/{incidencia['id']}", headers=analista).json()
    assert {e["tipoArchivo"] for e in detalle["evidencias"]} == {"fotografia"}
    assert detalle["captura"]["descripcionOperador"] == DESCRIPCION
    assert httpx.get(detalle["evidencias"][0]["enlaceTemporal"]).status_code == 200
    recomendacion = detalle["recomendaciones"][0]

    ruta = f"/api/recomendaciones/{recomendacion['id']}"
    assert api.post(f"{ruta}/aprobar", headers=analista, json={"comentario": "De acuerdo"}).json()[
        "estadoIncidencia"] == "en_seguimiento"
    assert api.post(f"{ruta}/rechazar", headers=analista, json={"comentario": "Cambio"}).status_code == 409

    sin_nota = api.patch(
        f"/api/incidencias/{incidencia['id']}", headers=analista, json={"estadoIncidencia": "resuelta"})
    assert sin_nota.status_code == 422
    cerrada = api.patch(f"/api/incidencias/{incidencia['id']}", headers=analista,
                        json={"estadoIncidencia": "resuelta", "nota": "Pagos confirmó la revisión."})
    assert cerrada.json()["estadoIncidencia"] == "resuelta"

    historial = api.get("/api/historial?codigoOrden=1026", headers=analista).json()
    assert [h["tipoAccion"] for h in historial] == [
        "incidencia_actualizada", "recomendacion_aprobada", "incidencia_registrada", "analisis_generado"]
    assert historial[1]["nombrePersona"] == "analista"


def test_rechazo_exige_motivo(api, doble, analista, foto_jpg):
    incidencia = registrar_caso(api, analista, foto_jpg)
    detalle = api.get(f"/api/incidencias/{incidencia['id']}", headers=analista).json()
    ruta = f"/api/recomendaciones/{detalle['recomendaciones'][0]['id']}/rechazar"
    assert api.post(ruta, headers=analista, json={"comentario": ""}).status_code == 422
    respuesta = api.post(ruta, headers=analista, json={"comentario": "Ya se atendió"})
    assert respuesta.json()["estadoIncidencia"] == "pendiente"


def test_ordenes_y_alertas(api, analista):
    ordenes = {o["codigoOrden"]: o for o in api.get("/api/ordenes", headers=analista).json()}
    alertas = {c: [a["tipoIncidencia"] for a in o["alertas"]] for c, o in ordenes.items() if o["alertas"]}
    assert alertas == {
        "TZ-1024": ["orden_sin_repartidor"], "TZ-1025": ["entrega_retrasada"],
        "TZ-1026": ["pago_pendiente"], "TZ-1028": ["pago_inconsistente"],
        "TZ-1032": ["entrega_sin_actualizacion"], "TZ-1033": ["entrega_retrasada"],
    }
    assert ordenes["TZ-1024"]["montoTotal"] == "1250.00"
    assert api.get("/api/ordenes/TZ-9999", headers=analista).status_code == 404
    assert {(o["comercio"]["pais"], o["moneda"]) for o in ordenes.values()} == {("Nicaragua", "NIO")}


def test_deteccion_no_duplica_y_permite_analizar(api, doble, analista):
    assert api.post("/api/incidencias/detectar", headers=analista).json()["incidenciasCreadas"] == 6
    assert api.post("/api/incidencias/detectar", headers=analista).json()["incidenciasCreadas"] == 0
    urgente = api.get("/api/incidencias", headers=analista).json()[0]
    doble.analisis = [{**ANALISIS, "tipo_incidencia": urgente["tipoIncidencia"]}]
    api.post("/api/agente/analizar", headers=analista, json={"idIncidencia": urgente["id"]})
    detalle = api.get(f"/api/incidencias/{urgente['id']}", headers=analista).json()
    assert detalle["recomendaciones"][0]["estadoRecomendacion"] == "pendiente"
    indicadores = api.get("/api/indicadores", headers=analista).json()
    assert indicadores["incidenciasAbiertas"] == 6
    assert indicadores["recomendacionesPendientes"] == 1


def test_reporte_de_campo(api, doble, analista, lector, foto_jpg, monkeypatch):
    autor = api.get("/api/perfil", headers=lector).json()["id"]
    monkeypatch.setattr(obtener_configuracion(), "usuario_reportes_id", autor)
    reporte = api.post(
        "/api/automatizaciones/capturas", headers=N8N, data={"descripcionOperador": DESCRIPCION},
        files={"fotografia": ("f.jpg", foto_jpg, "image/jpeg")},
    ).json()
    pendientes = api.get("/api/capturas/reportes", headers=analista).json()
    assert [c["id"] for c in pendientes] == [reporte["id"]]
    assert api.get("/api/incidencias", headers=analista).json() == []

    analisis = api.post("/api/agente/analizar", headers=analista, json={"idCaptura": reporte["id"]}).json()
    api.post("/api/incidencias", headers=analista, json={
        "idAnalisis": analisis["id"], "tipoIncidencia": "pago_inconsistente", "nivelPrioridad": "alta",
        "descripcion": "Reporte confirmado.",
    })
    assert api.get("/api/capturas/reportes", headers=analista).json() == []


def test_orden_inexistente_no_se_inventa(api, doble, analista, foto_jpg):
    doble.vision["codigos_orden_visibles"] = []
    captura = capturar(api, analista, foto_jpg, "La orden TZ 9999 no llega.").json()
    resultado = api.post(
        "/api/agente/analizar", headers=analista, json={"idCaptura": captura["id"]}).json()["resultado"]
    assert resultado["codigoOrden"] is None
    assert "TZ-9999" in resultado["informacionVerificada"][0]["texto"]


def test_respuesta_con_orden_inventada_se_reintenta(api, doble, analista):
    falsa = {**ANALISIS, "analisis": "Igual que TZ-7777."}
    doble.analisis = [falsa, ANALISIS]
    assert api.post("/api/agente/analizar", headers=analista, json={"codigoOrden": "TZ-1028"}).status_code == 200
    assert len(doble.solicitudes) == 2
    doble.analisis = [falsa]
    assert api.post("/api/agente/analizar", headers=analista, json={"codigoOrden": "TZ-1028"}).status_code == 502


def test_fallo_de_gemini_se_puede_reintentar(api, doble, analista, foto_jpg):
    doble.codigo_http = 401
    respuesta = capturar(api, analista, foto_jpg)
    assert respuesta.status_code == 502 and "rechazó su clave" in respuesta.json()["mensaje"]
    doble.codigo_http = 200
    assert capturar(api, analista, foto_jpg).json()["estadoCaptura"] == "procesada"


def test_respuesta_rechazada_no_se_guarda(api, doble, analista):
    doble.motivo = "SAFETY"
    respuesta = api.post("/api/agente/analizar", headers=analista, json={"codigoOrden": "TZ-1028"})
    assert respuesta.status_code == 502


def test_captura_solo_con_texto(api, doble, analista):
    captura = api.post("/api/capturas", headers=analista, data={"descripcionOperador": DESCRIPCION}).json()
    assert captura["tipoCaptura"] == "texto" and captura["codigoOrdenDetectado"] == "TZ-1026"
    assert doble.solicitudes == []
    assert api.post("/api/capturas", headers=analista, data={"descripcionOperador": " "}).status_code == 400


def test_asistente_consulta_registros(api, doble, analista):
    respuesta = api.post("/api/agente/consultar", headers=analista, json={
        "mensajes": [{"autor": "persona", "texto": "¿Qué pasa con la TZ-1024?"}]}).json()
    assert respuesta["consultasRealizadas"] == ["Orden TZ-1024"]
    salida = doble.solicitudes[-1]["contents"][-1]["parts"][0]["functionResponse"]
    assert "pendiente_asignacion" in str(salida["response"])


def test_permisos(api, doble, lector, inactivo):
    assert api.get("/api/ordenes").status_code == 401
    assert api.get("/api/ordenes", headers={"Authorization": "Bearer falso"}).status_code == 401
    assert api.get("/api/ordenes", headers=inactivo).status_code == 403
    assert api.get("/api/ordenes", headers=lector).status_code == 200
    assert api.post("/api/incidencias/detectar", headers=lector).status_code == 403
    assert api.get("/api/automatizaciones/indicadores", headers=lector).status_code == 401


def test_flujos_de_n8n(api, doble, analista, foto_jpg):
    incidencia = registrar_caso(api, analista, foto_jpg)
    ruta = f"/api/automatizaciones/incidencias/{incidencia['id']}"
    assert api.get(ruta, headers=N8N).json()["notificadaEn"] is None
    assert api.post(f"{ruta}/avisos/nueva_incidencia", headers=N8N).json() == {"entregado": True}
    assert api.post(f"{ruta}/avisos/nueva_incidencia", headers=N8N).json() == {"entregado": False}
    assert api.post(f"{ruta}/avisos/recordatorio", headers=N8N).json() == {"entregado": True}
    assert api.post(f"{ruta}/avisos/recordatorio", headers=N8N).json() == {"entregado": False}
    assert api.get("/api/automatizaciones/incidencias-sin-actualizacion", headers=N8N).json() == []
    assert api.post("/api/automatizaciones/deteccion", headers=N8N).json()["incidenciasCreadas"] == 6
    assert api.post("/api/automatizaciones/resumen", headers=N8N).json()["titular"]
    # La primera pasada limpia los archivos huérfanos de pruebas anteriores; la segunda no encuentra nada.
    api.post("/api/automatizaciones/retencion", headers=N8N)
    assert api.post("/api/automatizaciones/retencion", headers=N8N).json() == {"archivosEliminados": 0}
    detalle = api.get(f"/api/incidencias/{incidencia['id']}", headers=analista).json()
    assert httpx.get(detalle["evidencias"][0]["enlaceTemporal"]).status_code == 200
    assert api.get("/api/indicadores", headers=analista).json()["ultimoReporte"]["prioridades"] == ["TZ-1025"]
    avisos = api.get("/api/notificaciones", headers=analista).json()
    assert [a["tipoNotificacion"] for a in avisos] == ["resumen_operativo", "recordatorio", "nueva_incidencia"]
    assert api.post("/api/notificaciones/leidas", headers=analista).status_code == 204
    assert all(a["leidaEn"] for a in api.get("/api/notificaciones", headers=analista).json())


@pytest.mark.parametrize("tabla", ["ordenes", "incidencias", "perfiles", "registro_acciones"])
def test_rls_impide_acceso_directo(inactivo, analista, tabla):
    """Con la clave pública no se escribe nunca y solo lee un perfil activo."""
    url = f"{os.environ['SUPABASE_URL']}/rest/v1"
    publica = {"apikey": os.environ["PRUEBAS_SUPABASE_CLAVE_PUBLICA"]}
    assert httpx.get(f"{url}/{tabla}", headers=publica).status_code in (401, 403)
    if tabla != "perfiles":
        assert httpx.get(f"{url}/{tabla}", headers={**publica, **inactivo}).json() == []
    escritura = httpx.post(f"{url}/{tabla}", headers={**publica, **analista}, json={})
    assert escritura.status_code in (401, 403)
    funcion = httpx.post(
        f"{url}/rpc/decidir_recomendacion", headers={**publica, **analista},
        json={"p_recomendacion_id": "00000000-0000-0000-0000-000000000000",
              "p_usuario_id": "00000000-0000-0000-0000-000000000000", "p_decision": "aprobada", "p_comentario": ""})
    assert funcion.status_code in (401, 403)


def test_registro_manual_sin_ia_y_sin_duplicar(api, doble, analista):
    datos = {
        "codigoOrden": "1029", "tipoIncidencia": "problema_comercio", "nivelPrioridad": "media",
        "descripcion": "El comercio no tiene el producto.",
    }
    primera = api.post("/api/incidencias/manual", headers=analista, json=datos)
    assert primera.status_code == 201 and primera.json()["origenDeteccion"] == "manual"
    assert api.post("/api/incidencias/manual", headers=analista, json=datos).json()["id"] == primera.json()["id"]
    assert doble.solicitudes == []


def test_busqueda_y_limite_de_ordenes(api, analista):
    def buscar(consulta):
        return [o["codigoOrden"] for o in api.get(f"/api/ordenes?{consulta}", headers=analista).json()]

    assert buscar("busqueda=1024") == ["TZ-1024"]
    assert set(buscar("busqueda=electro")) == {"TZ-1025", "TZ-1029"}
    assert buscar("busqueda=%28%29") == []
    assert buscar("limite=1") == ["TZ-1033"]
