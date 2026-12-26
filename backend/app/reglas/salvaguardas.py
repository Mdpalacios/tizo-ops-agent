"""Controles que se aplican a la respuesta de la IA antes de guardarla.

El prompt pide un comportamiento; este módulo lo garantiza. Lo que aquí se
decide no depende del modelo:
  * los hechos verificados los escribe Python a partir de la base de datos;
  * un código de orden que no estaba en el contexto invalida la respuesta;
  * la prioridad no puede ser menor que la que marcan las reglas;
  * la revisión humana es siempre obligatoria.
"""

from app.esquemas.ia import HechoVerificado, RespuestaAnalisis, ResultadoAnalisis
from app.esquemas.operacion import Orden
from app.modelos.catalogos import ORDEN_PRIORIDAD, TipoAccion
from app.reglas.codigos import extraer_codigos

CONFIANZA_MAXIMA_SIN_ORDEN = 0.5


class RespuestaNoFiable(Exception):
    """La respuesta menciona datos que no estaban en el contexto."""


def _comprobar_codigos(respuesta: RespuestaAnalisis, codigos_permitidos: set[str]) -> None:
    """Rechaza respuestas que mencionan órdenes ajenas al caso."""
    textos = [
        respuesta.resumen, respuesta.analisis, respuesta.justificacion, respuesta.recomendacion,
        respuesta.mensaje_sugerido, *respuesta.informacion_reportada, *respuesta.contradicciones,
        *respuesta.informacion_faltante,
    ]
    inventados = set(extraer_codigos(*textos)) - codigos_permitidos
    if inventados:
        raise RespuestaNoFiable(f"Códigos que no están en el contexto: {', '.join(sorted(inventados))}")


def _prioridad_con_piso(respuesta: RespuestaAnalisis, orden: Orden | None):
    """Impide que la IA baje la prioridad que marcan las reglas.

    Vale la alerta más urgente de la orden, aunque la IA elija otro tipo.
    """
    pisos = [alerta.nivel_prioridad for alerta in (orden.alertas if orden else [])]
    return min([respuesta.nivel_prioridad, *pisos], key=lambda nivel: ORDEN_PRIORIDAD[nivel])


def aplicar_salvaguardas(
    respuesta: RespuestaAnalisis,
    orden: Orden | None,
    hechos: list[HechoVerificado],
    codigos_permitidos: set[str],
    contradicciones_objetivas: list[str],
    advertencias: list[str],
) -> ResultadoAnalisis:
    """Combina la propuesta del modelo con lo que Python sabe con certeza."""
    _comprobar_codigos(respuesta, codigos_permitidos)
    avisos = list(advertencias)
    faltante = list(respuesta.informacion_faltante)
    confianza = respuesta.nivel_confianza
    tipo_accion = respuesta.tipo_accion

    if orden is None:
        # Sin una orden registrada no se puede sostener una conclusión.
        confianza = min(confianza, CONFIANZA_MAXIMA_SIN_ORDEN)
        tipo_accion = TipoAccion.SOLICITAR_INFORMACION
        faltante.insert(0, "Un código de orden que exista en los registros.")

    prioridad = _prioridad_con_piso(respuesta, orden)
    if prioridad != respuesta.nivel_prioridad:
        avisos.append(
            f"El análisis propuso prioridad {respuesta.nivel_prioridad}; las reglas de operación exigen {prioridad}."
        )

    citados = set(respuesta.hechos_citados)
    return ResultadoAnalisis(
        codigo_orden=orden.codigo_orden if orden else None,
        hay_incidencia=respuesta.hay_incidencia,
        tipo_incidencia=respuesta.tipo_incidencia,
        nivel_prioridad=prioridad,
        resumen=respuesta.resumen,
        analisis=respuesta.analisis,
        justificacion=respuesta.justificacion,
        informacion_verificada=[
            hecho.model_copy(update={"citado": hecho.id in citados}) for hecho in hechos
        ],
        informacion_reportada=respuesta.informacion_reportada,
        contradicciones=[*contradicciones_objetivas, *respuesta.contradicciones],
        informacion_faltante=faltante,
        advertencias=avisos,
        tipo_accion=tipo_accion,
        recomendacion=respuesta.recomendacion,
        destinatario_mensaje=respuesta.destinatario_mensaje if respuesta.mensaje_sugerido else None,
        mensaje_sugerido=respuesta.mensaje_sugerido,
        nivel_confianza=confianza,
        requiere_revision_humana=True,
    )
