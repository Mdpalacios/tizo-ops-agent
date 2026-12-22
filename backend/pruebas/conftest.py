"""Preparación de las pruebas.

Las pruebas de reglas no necesitan nada. Las de integración usan un Supabase
local (nunca el de producción) y un doble de OpenAI; se omiten si no están
PRUEBAS_SUPABASE_URL, PRUEBAS_SUPABASE_CLAVE y PRUEBAS_BASE_DATOS.
"""

import io
import os
import subprocess
from pathlib import Path

import pytest
from PIL import Image

from pruebas.doble_openai import DobleOpenAI

CLAVE_AUTOMATIZACION = "clave-de-pruebas-automatizacion"
RAIZ = Path(__file__).resolve().parents[2]
doble_compartido = DobleOpenAI()

os.environ.update({
    "SUPABASE_URL": os.getenv("PRUEBAS_SUPABASE_URL", "http://127.0.0.1:1"),
    "SUPABASE_CLAVE_SERVIDOR": os.getenv("PRUEBAS_SUPABASE_CLAVE", "sin-configurar"),
    "OPENAI_API_KEY": "clave-de-pruebas", "OPENAI_BASE_URL": doble_compartido.url,
    "OPENAI_MODELO_TEXTO": "doble", "OPENAI_MODELO_VISION": "doble", "OPENAI_MODELO_AUDIO": "doble",
    "N8N_URL": "", "N8N_CLAVE_WEBHOOK": CLAVE_AUTOMATIZACION,
})


@pytest.fixture
def doble() -> DobleOpenAI:
    """Doble de OpenAI con sus respuestas iniciales."""
    doble_compartido.restablecer()
    return doble_compartido


@pytest.fixture(scope="session")
def base_local() -> None:
    """Comprueba que hay un Supabase local; si no, omite la prueba."""
    url = os.getenv("PRUEBAS_SUPABASE_URL", "")
    if not (url and os.getenv("PRUEBAS_SUPABASE_CLAVE") and os.getenv("PRUEBAS_BASE_DATOS")):
        pytest.skip("Sin Supabase local configurado")
    if "127.0.0.1" not in url and "localhost" not in url:
        pytest.fail("Las pruebas de integración solo se ejecutan contra un Supabase local.")


@pytest.fixture
def datos_demo(base_local: None) -> None:
    """Restablece los datos de demostración."""
    subprocess.run(
        ["psql", os.environ["PRUEBAS_BASE_DATOS"], "-q", "-v", "ON_ERROR_STOP=1",
         "-c", "DELETE FROM public.incidencias; DELETE FROM public.capturas_operativas;"
               "DELETE FROM public.notificaciones; DELETE FROM public.reportes_operativos;",
         "-f", str(RAIZ / "base_datos" / "datos_demo.sql")],
        check=True,
    )


def _crear_cuenta(correo: str, rol: str, activo: bool) -> dict[str, str]:
    """Crea una cuenta, define su perfil y devuelve la cabecera de acceso."""
    from supabase import create_client

    from app.base_datos.conexion import obtener_supabase

    administracion = obtener_supabase().auth.admin
    for usuario in administracion.list_users():
        if usuario.email == correo:
            obtener_supabase().table("registro_acciones").delete().eq("usuario_id", usuario.id).execute()
            obtener_supabase().table("analisis_ia").delete().eq("solicitado_por", usuario.id).execute()
            administracion.delete_user(usuario.id)
    usuario = administracion.create_user(
        {"email": correo, "password": "Clave-de-pruebas-1", "email_confirm": True}
    ).user
    obtener_supabase().table("perfiles").update({"rol": rol, "activo": activo}).eq("id", usuario.id).execute()
    # Cliente aparte: iniciar sesión cambia la identidad del cliente que la inicia.
    cliente = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_CLAVE_SERVIDOR"])
    sesion = cliente.auth.sign_in_with_password({"email": correo, "password": "Clave-de-pruebas-1"}).session
    return {"Authorization": f"Bearer {sesion.access_token}"}


@pytest.fixture
def analista(datos_demo: None) -> dict[str, str]:
    """Persona con permiso para operar."""
    return _crear_cuenta("analista@pruebas.local", "analista", True)


@pytest.fixture
def lector(datos_demo: None) -> dict[str, str]:
    """Persona de solo lectura."""
    return _crear_cuenta("lector@pruebas.local", "consulta", True)


@pytest.fixture
def inactivo(datos_demo: None) -> dict[str, str]:
    """Cuenta recién creada, sin activar."""
    return _crear_cuenta("nuevo@pruebas.local", "consulta", False)


@pytest.fixture
def api():
    """Cliente HTTP de la aplicación."""
    from fastapi.testclient import TestClient

    from app.main import aplicacion

    return TestClient(aplicacion)


@pytest.fixture
def foto_jpg() -> bytes:
    """Imagen JPG válida."""
    salida = io.BytesIO()
    Image.new("RGB", (640, 480), "white").save(salida, "JPEG")
    return salida.getvalue()


@pytest.fixture
def audio_webm() -> bytes:
    """Contenido con la firma de un archivo WebM."""
    return b"\x1a\x45\xdf\xa3" + b"\x00" * 2000
