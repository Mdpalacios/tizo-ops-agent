// Textos en español para los valores que maneja la API.

import type { NivelPrioridad, TipoIncidencia } from "@/types/operacion";

export const etiquetasPrioridad: Record<NivelPrioridad, string> = {
  critica: "Crítica",
  alta: "Alta",
  media: "Media",
  baja: "Baja",
};

export const prioridades = Object.keys(etiquetasPrioridad) as NivelPrioridad[];

export const etiquetasTipo: Record<TipoIncidencia, string> = {
  orden_sin_repartidor: "Orden sin repartidor",
  pago_pendiente: "Pago pendiente",
  pago_inconsistente: "Pago inconsistente",
  entrega_retrasada: "Entrega retrasada",
  entrega_sin_actualizacion: "Entrega sin actualización",
  entrega_fallida: "Entrega fallida",
  problema_comercio: "Problema del comercio",
  problema_producto: "Problema con el producto",
  evidencia_entrega: "Evidencia de entrega",
  otra: "Otra",
};

export const tiposIncidencia = Object.keys(etiquetasTipo) as TipoIncidencia[];

export const etiquetasEstadoOrden: Record<string, string> = {
  creada: "Creada",
  en_preparacion: "En preparación",
  lista: "Lista para recoger",
  en_camino: "En camino",
  completada: "Completada",
  cancelada: "Cancelada",
};

const etiquetasGenerales: Record<string, string> = {
  ...etiquetasEstadoOrden,
  ...etiquetasTipo,
  // Pagos
  pendiente: "Pendiente",
  confirmado: "Confirmado",
  rechazado: "Rechazado",
  reembolsado: "Reembolsado",
  // Entregas
  sin_iniciar: "Sin iniciar",
  pendiente_asignacion: "Sin repartidor",
  asignada: "Asignada",
  en_ruta: "En ruta",
  entregada: "Entregada",
  fallida: "Fallida",
  // Incidencias y recomendaciones
  en_seguimiento: "En seguimiento",
  resuelta: "Resuelta",
  descartada: "Descartada",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
  captura: "Captura del analista",
  reglas: "Detección automática",
  consulta: "Análisis de una orden",
  manual: "Registro manual",
  // Destinatarios
  cliente: "Cliente",
  comercio: "Comercio",
  repartidor: "Repartidor",
  sistema: "Sistema",
  operaciones: "Operaciones",
  equipo_pagos: "Equipo de pagos",
  // Fotografías
  etiqueta_orden: "Etiqueta de orden",
  comprobante_pago: "Comprobante de pago",
  producto: "Producto",
  pantalla_operativa: "Pantalla operativa",
  otro: "Otro",
  // Bitácora
  analisis_generado: "Análisis de IA generado",
  incidencia_registrada: "Incidencia registrada",
  incidencia_detectada: "Incidencia detectada por las reglas",
  incidencia_actualizada: "Incidencia actualizada",
  analisis_vinculado: "Análisis sumado a la incidencia",
  recomendacion_aprobada: "Recomendación aprobada",
  recomendacion_rechazada: "Recomendación rechazada",
  aviso_nueva_incidencia: "Aviso de nueva incidencia",
  aviso_recordatorio: "Recordatorio de seguimiento",
  aviso_n8n_fallido: "No se pudo avisar a n8n",
  resumen_generado: "Resumen operativo generado",
};

/** Texto legible de cualquier valor; si no se conoce, quita los guiones bajos. */
export function etiquetar(valor: string): string {
  return etiquetasGenerales[valor] ?? valor.replaceAll("_", " ");
}
