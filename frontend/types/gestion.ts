// Tipos de capturas, análisis, incidencias y panel.
// Coinciden con backend/app/esquemas/gestion.py e ia.py.

import type { NivelPrioridad, TipoIncidencia } from "./operacion";

export interface Perfil {
  id: string;
  nombreCompleto: string;
  rol: "analista" | "consulta";
}

/** Lectura de la fotografía. Conserva los nombres del contrato con la IA. */
export interface DatosFotografia {
  tipo_documento: string;
  es_legible: boolean;
  texto_extraido: string;
  monto_visible: string | null;
  moneda_visible: string | null;
  referencia_visible: string | null;
  descripcion_visual: string;
  confianza: number;
}

export interface Captura {
  id: string;
  tipoCaptura: "fotografia" | "voz" | "mixta";
  estadoCaptura: string;
  codigoOrdenDetectado: string | null;
  codigosEnConflicto: string[];
  descripcionOperador: string | null;
  transcripcionVoz: string | null;
  datosFotografia: DatosFotografia | null;
  repetida: boolean;
  idIncidencia: string | null;
}

export interface HechoVerificado {
  id: string;
  texto: string;
  citado: boolean;
}

export interface ResultadoAnalisis {
  codigoOrden: string | null;
  hayIncidencia: boolean;
  tipoIncidencia: TipoIncidencia;
  nivelPrioridad: NivelPrioridad;
  resumen: string;
  analisis: string;
  justificacion: string;
  informacionVerificada: HechoVerificado[];
  informacionReportada: string[];
  contradicciones: string[];
  informacionFaltante: string[];
  advertencias: string[];
  tipoAccion: string;
  recomendacion: string;
  destinatarioMensaje: string | null;
  mensajeSugerido: string | null;
  nivelConfianza: number;
  requiereRevisionHumana: boolean;
}

export interface Analisis {
  id: string;
  idIncidencia: string | null;
  modeloUtilizado: string;
  versionInstrucciones: string;
  creadoEn: string;
  resultado: ResultadoAnalisis;
}

export type EstadoIncidencia = "pendiente" | "en_seguimiento" | "resuelta" | "descartada";

export interface Incidencia {
  id: string;
  codigoOrden: string | null;
  nombreComercio: string | null;
  pais: string | null;
  tipoIncidencia: TipoIncidencia;
  nivelPrioridad: NivelPrioridad;
  descripcion: string;
  estadoIncidencia: EstadoIncidencia;
  origenDeteccion: string;
  notaResolucion: string | null;
  creadaEn: string;
  actualizadaEn: string;
  notificadaEn: string | null;
}

export interface Recomendacion {
  id: string;
  idIncidencia: string;
  tipoAccion: string;
  accionRecomendada: string;
  justificacion: string;
  destinatarioMensaje: string | null;
  mensajeSugerido: string | null;
  estadoRecomendacion: "pendiente" | "aprobada" | "rechazada";
  comentarioDecision: string | null;
  decididaPor: string | null;
  decididaEn: string | null;
  creadaEn: string;
  incidencia: Incidencia | null;
}

export interface Evidencia {
  tipoArchivo: "fotografia" | "audio";
  tipoMime: string;
  enlaceTemporal: string | null;
  creadoEn: string;
}

export interface RegistroAccion {
  id: string;
  origen: "persona" | "n8n" | "sistema";
  nombrePersona: string | null;
  tipoAccion: string;
  idIncidencia: string | null;
  codigoOrden: string | null;
  detalle: Record<string, string | null>;
  creadoEn: string;
}

export interface DetalleIncidencia extends Incidencia {
  captura: Captura | null;
  evidencias: Evidencia[];
  analisis: Analisis[];
  recomendaciones: Recomendacion[];
  acciones: RegistroAccion[];
}

export interface ReporteOperativo {
  id: string;
  titular: string;
  resumen: string;
  prioridades: string[];
  modeloUtilizado: string;
  creadoEn: string;
}

export interface Indicadores {
  ordenesActivas: number;
  ordenesConAlerta: number;
  incidenciasAbiertas: number;
  recomendacionesPendientes: number;
  ordenesPorEstado: Record<string, number>;
  incidenciasPorPrioridad: Partial<Record<NivelPrioridad, number>>;
  incidenciasPorTipo: Partial<Record<TipoIncidencia, number>>;
  incidenciasUrgentes: Incidencia[];
  ultimoReporte: ReporteOperativo | null;
}

export interface Notificacion {
  id: string;
  idIncidencia: string | null;
  tipoNotificacion: string;
  titulo: string;
  mensaje: string;
  leidaEn: string | null;
  creadaEn: string;
}

export interface MensajeConversacion {
  autor: "persona" | "asistente";
  texto: string;
}

export interface RespuestaAsistente {
  texto: string;
  consultasRealizadas: string[];
}
