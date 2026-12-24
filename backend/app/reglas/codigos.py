"""Reconocimiento de códigos de orden y limpieza de datos sensibles."""

import re

from app.errores import ErrorOperativo

# Acepta "TZ-1024", "tz 1024", "T Z 1024", "té zeta 1024" y "te-zeta-1024",
# que son las formas en que suele escribirse o dictarse desde el teclado.
_PATRON_CODIGO = re.compile(
    r"\b(?:t\.?\s*z\.?|t[eé][\s-]*zeta)[\s\-–.:#]*"
    # Dígitos seguidos («1024») o dictados en grupos («10 24», «1.024»).
    r"(\d{3,8}|\d{1,2}(?:[\s.,]\d{1,3}){1,3})\b", re.IGNORECASE,
)
# Una secuencia de 13 a 19 dígitos puede ser un número de tarjeta.
# Seguidos o con un separador; o en grupos (4-4-4-4 y 4-6-5) con puntos o varios espacios.
_PATRON_TARJETA = re.compile(
    r"(?<!\d)(?:(?:\d{4}[ .\-]{1,3}){3}\d{1,7}|\d{4}[ .\-]{1,3}\d{6}[ .\-]{1,3}\d{5}|(?:\d[ -]?){12,18}\d)(?!\d)"
)


def extraer_codigos(*textos: str | None) -> list[str]:
    """Devuelve los códigos TZ-#### encontrados, normalizados y sin repetir."""
    encontrados: list[str] = []
    for texto in textos:
        for coincidencia in _PATRON_CODIGO.finditer(texto or ""):
            codigo = "TZ-" + re.sub(r"\D", "", coincidencia.group(1))
            if codigo not in encontrados:
                encontrados.append(codigo)
    return encontrados


def normalizar_codigo(texto: str | None) -> str | None:
    """Normaliza un código escrito a mano; admite también solo los dígitos."""
    limpio = (texto or "").strip()
    if not limpio:
        return None
    if limpio.isdigit():
        limpio = f"TZ-{limpio}"
    codigos = extraer_codigos(limpio)
    return codigos[0] if codigos else None


def exigir_codigo_valido(texto: str | None) -> str | None:
    """Como normalizar_codigo, pero falla si se escribió algo que no es un código."""
    codigo = normalizar_codigo(texto)
    if codigo is None and (texto or "").strip():
        raise ErrorOperativo("El código de orden debe tener la forma TZ-1024.")
    return codigo


def ocultar_tarjetas(texto: str) -> str:
    """Oculta posibles números de tarjeta antes de guardar o enviar a la IA."""
    return _PATRON_TARJETA.sub("[número oculto]", texto)
