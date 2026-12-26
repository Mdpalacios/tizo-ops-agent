"""Pruebas de las reglas de negocio, sin red ni base de datos."""

import io
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from PIL import Image

from app.agentes.contexto import construir_contexto
from app.base_datos import evidencias
from app.base_datos.conexion import leer_todo
from app.errores import ErrorOperativo
from app.esquemas.ia import RespuestaAnalisis, RespuestaVision
from app.esquemas.operacion import Orden
from app.reglas.archivos import preparar_fotografia
from app.reglas.codigos import exigir_codigo_valido, extraer_codigos, normalizar_codigo, ocultar_tarjetas
from app.reglas.comparacion import comparar_fotografia, leer_monto
from app.reglas.deteccion import detectar_alertas
from app.reglas.salvaguardas import RespuestaNoFiable, aplicar_salvaguardas
from pruebas.doble_gemini import ANALISIS, VISION

AHORA = datetime(2026, 12, 22, 18, 0, tzinfo=UTC)


def hace(minutos: int) -> datetime:
    """Momento relativo a AHORA; negativo = futuro."""
    return AHORA - timedelta(minutes=minutos)


def crear_orden(**cambios) -> Orden:
    """Orden sana: pagada, en ruta y a tiempo."""
    entrega = {
        "estado_entrega": "en_ruta", "repartidor_referencia": "REP-DEMO-01",
        "fecha_estimada": hace(-20), "ultima_actualizacion": hace(5), **cambios.pop("entrega", {}),
    }
    pago = {
        "referencia_transaccion": "DEMO-PAG-1", "metodo_pago": "tarjeta", "estado_pago": "confirmado",
        "monto": Decimal("100.00"), "moneda": "NIO", "fecha_registro": hace(60), **cambios.pop("pago", {}),
    }
    return Orden(**{
        "id": "1", "codigo_orden": "TZ-2001", "resumen_pedido": "Café", "estado_orden": "en_camino",
        "comercio": {
            "codigo_comercio": "COM-1", "nombre_comercio": "Demo", "pais": "Nicaragua", "ciudad": "Managua",
            "estado_comercio": "activo", "es_demostracion": True,
        },
        "estado_pago": "confirmado", "monto_total": Decimal("100.00"), "moneda": "NIO",
        "es_demostracion": True, "fecha_creacion": hace(60), "pagos": [pago], "entrega": entrega, **cambios,
    })


# ----------------------------------------------------------------- Códigos


@pytest.mark.parametrize("texto, esperado", [
    ("La orden TZ-1024 lleva tiempo", ["TZ-1024"]),
    ("orden tz 1024 y también T.Z. 1025", ["TZ-1024", "TZ-1025"]),
    ("te zeta 1024", ["TZ-1024"]),
    ("Té-Zeta, no sé", []),
    ("TZ 10 24", ["TZ-1024"]),
    ("TZ 1.024", ["TZ-1024"]),
    ("la TZ 1024 20 minutos tarde", ["TZ-1024"]),
    ("TZ-1024, TZ-1024", ["TZ-1024"]),
    ("llamar al 8888 1024", []),
])
def test_extraer_codigos(texto, esperado):
    assert extraer_codigos(texto) == esperado


def test_normalizar_codigo():
    assert normalizar_codigo(" 1024 ") == "TZ-1024"
    assert normalizar_codigo("tz1024") == "TZ-1024"
    assert normalizar_codigo("hola") is None
    assert normalizar_codigo(None) is None


def test_ocultar_tarjetas():
    assert ocultar_tarjetas("tarjeta 4111 1111 1111 1111 vence") == "tarjeta [número oculto] vence"
    assert ocultar_tarjetas("orden TZ-1024 por 1250.00") == "orden TZ-1024 por 1250.00"


# --------------------------------------------------------------- Detección


def tipos(orden: Orden) -> list[tuple[str, str]]:
    """Tipo y prioridad de cada alerta."""
    return [(a.tipo_incidencia, a.nivel_prioridad) for a in detectar_alertas(orden, AHORA)]


def test_orden_sana_no_genera_alertas():
    assert tipos(crear_orden()) == []


@pytest.mark.parametrize("minutos, esperado", [
    (19, []), (20, [("orden_sin_repartidor", "media")]), (45, [("orden_sin_repartidor", "alta")]),
])
def test_sin_repartidor(minutos, esperado):
    entrega = {
        "estado_entrega": "pendiente_asignacion", "repartidor_referencia": None,
        "ultima_actualizacion": hace(minutos),
    }
    assert tipos(crear_orden(estado_orden="lista", entrega=entrega)) == esperado


@pytest.mark.parametrize("retraso, prioridad", [(10, "media"), (30, "alta"), (120, "critica")])
def test_entrega_retrasada(retraso, prioridad):
    assert tipos(crear_orden(entrega={"fecha_estimada": hace(retraso)})) == [("entrega_retrasada", prioridad)]


def test_entrega_sin_actualizacion():
    assert tipos(crear_orden(entrega={"ultima_actualizacion": hace(40)})) == [
        ("entrega_sin_actualizacion", "media")
    ]


@pytest.mark.parametrize("cambios", [
    {"pago": {"monto": Decimal("90.00")}},
    {"pago": {"moneda": "USD"}},
    {"pago": {"estado_pago": "pendiente"}},
    {"estado_pago": "pendiente"},
])
def test_pago_inconsistente(cambios):
    assert tipos(crear_orden(**cambios)) == [("pago_inconsistente", "alta")]


def test_pago_pendiente():
    assert tipos(crear_orden(
        estado_orden="creada", estado_pago="pendiente", pago={"estado_pago": "pendiente"},
        entrega={"estado_entrega": "sin_iniciar"},
    )) == [("pago_pendiente", "media")]


def test_orden_cerrada_no_genera_alertas():
    assert tipos(crear_orden(estado_orden="completada", entrega={"fecha_estimada": hace(500)})) == []


# ------------------------------------------------------------- Comparación


@pytest.mark.parametrize("texto, esperado", [
    ("C$ 1,250.00", "1250.00"), ("1.250,50", "1250.50"), ("1250", "1250"), ("1,250", "1250"),
    ("Q 358.75", "358.75"), ("sin monto", None), (None, None),
])
def test_leer_monto(texto, esperado):
    assert leer_monto(texto) == (Decimal(esperado) if esperado else None)


def test_comparar_fotografia_encuentra_diferencias():
    diferencias = comparar_fotografia(RespuestaVision(**{**VISION, "moneda_visible": "USD"}), crear_orden())
    assert len(diferencias) == 3  # monto, moneda y referencia


def test_comparar_fotografia_que_coincide():
    foto = RespuestaVision(**{
        **VISION, "monto_visible": "100.00", "moneda_visible": "NIO", "referencia_visible": "demo-pag-1",
    })
    assert comparar_fotografia(foto, crear_orden()) == []


# ------------------------------------------------------------ Salvaguardas


def aplicar(orden: Orden | None, **cambios):
    """Aplica las salvaguardas a una respuesta de ejemplo."""
    contexto = construir_contexto(orden, [], AHORA, codigo_solicitado="TZ-9999")
    return aplicar_salvaguardas(
        RespuestaAnalisis(**{**ANALISIS, **cambios}), contexto.orden, contexto.hechos,
        contexto.codigos_permitidos(), contexto.diferencias, contexto.advertencias,
    )


def test_rechaza_ordenes_inventadas():
    with pytest.raises(RespuestaNoFiable):
        aplicar(crear_orden(), analisis="Parecido a la orden TZ-5555.")


def test_hechos_los_escribe_python_y_se_ignoran_citas_falsas():
    resultado = aplicar(crear_orden())
    assert {h.id for h in resultado.informacion_verificada if h.citado} == {"H5", "H6"}
    assert "TZ-2001 existe" in resultado.informacion_verificada[1].texto


def test_la_ia_no_puede_bajar_la_prioridad_de_las_reglas():
    orden = crear_orden(pago={"monto": Decimal("90.00")})
    orden.alertas = detectar_alertas(orden, AHORA)
    resultado = aplicar(orden, nivel_prioridad="baja")
    assert resultado.nivel_prioridad == "alta"
    assert any("prioridad" in aviso for aviso in resultado.advertencias)


def test_sin_orden_pide_informacion():
    resultado = aplicar(None)
    assert resultado.codigo_orden is None
    assert resultado.tipo_accion == "solicitar_informacion"
    assert resultado.nivel_confianza <= 0.5
    assert "TZ-9999" in resultado.informacion_verificada[0].texto


def test_un_comprobante_nunca_confirma_el_pago():
    orden = crear_orden(estado_pago="pendiente", pago={"estado_pago": "pendiente"})
    contexto = construir_contexto(orden, [], AHORA, fotografia=RespuestaVision(**VISION))
    assert any("no confirma un pago" in aviso for aviso in contexto.advertencias)
    assert any("no tiene un pago confirmado" in aviso for aviso in contexto.advertencias)


# ---------------------------------------------------------------- Archivos


def test_fotografia_pierde_la_ubicacion():
    imagen, salida = Image.new("RGB", (3000, 1000)), io.BytesIO()
    exif = Image.Exif()
    exif[0x8825] = {1: "N", 2: (12.0, 6.0, 0.0)}
    imagen.save(salida, "JPEG", exif=exif)
    archivo = preparar_fotografia(salida.getvalue())
    resultado = Image.open(io.BytesIO(archivo.contenido))
    assert not resultado.getexif()
    assert resultado.width == 2048


@pytest.mark.parametrize("contenido", [b"", b"no soy una imagen", b"\xff\xd8\xff\xe0 cortada"])
def test_fotografia_invalida(contenido):
    with pytest.raises(ErrorOperativo):
        preparar_fotografia(contenido)


# ----------------------------------------------------- Casos que no se pueden perder


def test_la_prioridad_minima_no_depende_del_tipo_elegido():
    orden = crear_orden(entrega={"fecha_estimada": hace(200)})
    orden.alertas = detectar_alertas(orden, AHORA)
    resultado = aplicar(orden, tipo_incidencia="otra", nivel_prioridad="baja")
    assert resultado.nivel_prioridad == "critica"


@pytest.mark.parametrize("estado_pago, prioridad", [("confirmado", "critica"), ("pendiente", "alta")])
def test_entrega_fallida(estado_pago, prioridad):
    orden = crear_orden(
        estado_pago=estado_pago, pago={"estado_pago": estado_pago}, entrega={"estado_entrega": "fallida"},
    )
    assert ("entrega_fallida", prioridad) in tipos(orden)


@pytest.mark.parametrize("texto", ["TZ-99", "TZ-1O24", "hola"])
def test_un_codigo_mal_escrito_se_avisa(texto):
    with pytest.raises(ErrorOperativo):
        exigir_codigo_valido(texto)


def test_leer_todo_no_se_queda_en_la_primera_pagina():
    class Consulta:
        def range(self, desde, hasta):
            # El servidor devuelve como máximo 2 filas, aunque se pidan más.
            self.data = list(range(5))[desde:min(hasta + 1, desde + 2)]
            return self

        def execute(self):
            return self

    assert leer_todo(Consulta) == [0, 1, 2, 3, 4]


# ------------------------------------------------------------- Privacidad


@pytest.mark.parametrize("texto", [
    "4111.1111.1111.1111", "4111  1111  1111  1111", "4111 - 1111 - 1111 - 1111", "3782.822463.10005",
])
def test_ocultar_tarjetas_con_otros_separadores(texto):
    assert ocultar_tarjetas(texto) == "[número oculto]"


def test_la_retencion_solo_borra_archivos_de_capturas_inexistentes(monkeypatch):
    viva, huerfana = "00000000-0000-0000-0000-000000000001", "00000000-0000-0000-0000-000000000002"
    borrados = []

    class Bucket:
        def list(self, ruta, opciones=None):
            if ruta:
                return [{"name": "fotografia.jpg"}]
            return [{"name": n} for n in [viva, huerfana, "otra-cosa"]][opciones["offset"]:]

        def remove(self, rutas):
            borrados.extend(rutas)

    class Tabla:
        def __getattr__(self, _):
            return lambda *a, **k: self

        data = [{"id": viva}]

    monkeypatch.setattr(evidencias, "_bucket", Bucket)
    monkeypatch.setattr(evidencias, "obtener_supabase", Tabla)
    assert evidencias._eliminar_huerfanos() == 1
    assert borrados == [f"{huerfana}/fotografia.jpg"]
