"""Contraste entre lo que se lee en una fotografía y los registros."""

from decimal import Decimal, InvalidOperation

from app.esquemas.ia import RespuestaVision
from app.esquemas.operacion import Orden
from app.modelos.catalogos import TipoDocumento
from app.reglas.deteccion import pago_confirmado


def leer_monto(texto: str | None) -> Decimal | None:
    """Convierte «C$ 1,250.00», «1.250,00» o «1250» en un decimal."""
    limpio = "".join(c for c in texto or "" if c.isdigit() or c in ".,").strip(".,")
    if not limpio:
        return None
    # El último separador con uno o dos dígitos detrás es el decimal.
    posicion = max(limpio.rfind("."), limpio.rfind(","))
    if posicion != -1 and len(limpio) - posicion - 1 <= 2:
        entero, decimales = limpio[:posicion], limpio[posicion + 1:]
    else:
        entero, decimales = limpio, "0"
    try:
        return Decimal(f"{entero.replace('.', '').replace(',', '')}.{decimales}")
    except InvalidOperation:
        return None


def comparar_fotografia(foto: RespuestaVision, orden: Orden) -> list[str]:
    """Lista las diferencias objetivas entre la fotografía y la orden."""
    diferencias: list[str] = []
    monto = leer_monto(foto.monto_visible)
    if monto is not None and monto != orden.monto_total:
        diferencias.append(
            f"La fotografía muestra {monto} y la orden registra {orden.monto_total} {orden.moneda}."
        )
    if foto.moneda_visible and foto.moneda_visible != orden.moneda:
        diferencias.append(
            f"La fotografía muestra la moneda {foto.moneda_visible} y la orden usa {orden.moneda}."
        )
    referencias = {pago.referencia_transaccion.upper() for pago in orden.pagos}
    if foto.referencia_visible and foto.referencia_visible.strip().upper() not in referencias:
        diferencias.append(
            f"La referencia «{foto.referencia_visible}» de la fotografía no está en el registro de pagos."
        )
    return diferencias


def advertencias_fotografia(foto: RespuestaVision, orden: Orden | None) -> list[str]:
    """Avisos fijos que no dependen de lo que opine el modelo."""
    avisos: list[str] = []
    if not foto.es_legible:
        avisos.append("La fotografía no es legible. Conviene tomar otra con mejor luz y enfoque.")
    if foto.tipo_documento == TipoDocumento.COMPROBANTE_PAGO:
        avisos.append("Una fotografía de un comprobante no confirma un pago: solo lo confirma el registro de pagos.")
        if orden is not None and not pago_confirmado(orden):
            avisos.append("El registro de pagos no tiene un pago confirmado para esta orden.")
    if foto.tipo_documento == TipoDocumento.EVIDENCIA_ENTREGA and (
        orden is None or orden.entrega is None or orden.entrega.estado_entrega != "entregada"
    ):
        avisos.append("La evidencia no cambia el estado de la entrega: debe validarla una persona.")
    return avisos
