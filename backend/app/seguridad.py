"""Identidad y permisos.

Las personas entran con el token de Supabase Auth; n8n, con una clave
compartida. Ningún endpoint, salvo el de salud, es público.
"""

import hashlib
import hmac
import time
from typing import Annotated

from fastapi import Depends, Header
from supabase_auth.errors import AuthError, AuthRetryableError

from app.base_datos.conexion import obtener_supabase
from app.configuracion import obtener_configuracion
from app.errores import ErrorOperativo
from app.esquemas.gestion import Perfil

# Evita consultar a Supabase en cada solicitud. Al desactivar un perfil, el
# acceso se corta como máximo en este tiempo.
SEGUNDOS_CACHE = 60
_cache_perfiles: dict[str, tuple[float, Perfil]] = {}


def _buscar_perfil(token: str) -> Perfil:
    """Valida el token con Supabase y exige un perfil activo."""
    try:
        respuesta = obtener_supabase().auth.get_user(token)
    except AuthRetryableError as error:
        # Fallo temporal de Supabase: no es motivo para cerrar la sesión.
        raise ErrorOperativo("No se pudo comprobar tu sesión. Intenta de nuevo.", 503) from error
    except AuthError as error:
        raise ErrorOperativo("Tu sesión venció. Vuelve a entrar.", 401) from error
    if respuesta is None:
        raise ErrorOperativo("Tu sesión no es válida. Vuelve a entrar.", 401)
    filas = (
        obtener_supabase().table("perfiles").select("id, nombre_completo, rol")
        .eq("id", respuesta.user.id).eq("activo", True).execute().data
    )
    if not filas:
        raise ErrorOperativo("Tu cuenta todavía no está activada.", 403)
    return Perfil(**filas[0])


def obtener_persona(authorization: Annotated[str, Header()] = "") -> Perfil:
    """Devuelve la persona que hace la solicitud."""
    esquema, _, token = authorization.partition(" ")
    if esquema.lower() != "bearer" or not token:
        raise ErrorOperativo("Debes iniciar sesión.", 401)
    huella, ahora = hashlib.sha256(token.encode()).hexdigest(), time.monotonic()
    guardado = _cache_perfiles.get(huella)
    if guardado and guardado[0] > ahora:
        return guardado[1]
    perfil = _buscar_perfil(token)
    for clave in [clave for clave, (vence, _) in list(_cache_perfiles.items()) if vence <= ahora]:
        _cache_perfiles.pop(clave, None)
    _cache_perfiles[huella] = (ahora + SEGUNDOS_CACHE, perfil)
    return perfil


Persona = Annotated[Perfil, Depends(obtener_persona)]


def exigir_analista(persona: Persona) -> Perfil:
    """Permite operar solo a quien tiene el rol de analista."""
    if persona.rol != "analista":
        raise ErrorOperativo("Tu cuenta es de solo lectura.", 403)
    return persona


Analista = Annotated[Perfil, Depends(exigir_analista)]

MAXIMO_IA_POR_MINUTO = 20
# shortcut: vive en memoria de un solo proceso; con varias instancias, llevarlo a la base de datos.
_usos_ia: dict[str, list[float]] = {}


def contar_uso_ia(usuario_id: str) -> None:
    """Impide que una cuenta agote la cuota de la IA."""
    ahora = time.monotonic()
    usos = [momento for momento in _usos_ia.get(usuario_id, []) if ahora - momento < 60]
    if len(usos) >= MAXIMO_IA_POR_MINUTO:
        raise ErrorOperativo("Hiciste muchas solicitudes seguidas. Espera un minuto.", 429)
    _usos_ia[usuario_id] = [*usos, ahora]


def limitar_uso_ia(analista: Analista) -> Perfil:
    """Aplica el límite de la IA a quien hace la solicitud."""
    contar_uso_ia(analista.id)
    return analista


AnalistaIa = Annotated[Perfil, Depends(limitar_uso_ia)]


def exigir_automatizacion(x_clave_automatizacion: Annotated[str, Header()] = "") -> None:
    """Autentica a n8n con la clave compartida, en tiempo constante."""
    esperada = obtener_configuracion().n8n_clave_webhook
    if not hmac.compare_digest(x_clave_automatizacion.encode(), esperada.encode()):
        raise ErrorOperativo("Automatización no autorizada.", 401)
