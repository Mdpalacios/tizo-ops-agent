// Tipos de órdenes, pagos y entregas.
// Coinciden con backend/app/esquemas/operacion.py.

export type NivelPrioridad = "critica" | "alta" | "media" | "baja";

export type TipoIncidencia =
  | "orden_sin_repartidor"
  | "pago_pendiente"
  | "pago_inconsistente"
  | "entrega_retrasada"
  | "entrega_sin_actualizacion"
  | "entrega_fallida"
  | "problema_comercio"
  | "problema_producto"
  | "evidencia_entrega"
  | "otra";

export interface Comercio {
  codigoComercio: string;
  nombreComercio: string;
  pais: string;
  ciudad: string;
  estadoComercio: string;
  esDemostracion: boolean;
}

export interface Pago {
  referenciaTransaccion: string;
  metodoPago: string;
  estadoPago: string;
  /** Decimal como texto, para no perder precisión. */
  monto: string;
  moneda: string;
  fechaRegistro: string;
  fechaConfirmacion: string | null;
}

export interface Entrega {
  estadoEntrega: string;
  repartidorReferencia: string | null;
  fechaAsignacion: string | null;
  fechaEstimada: string | null;
  fechaEntrega: string | null;
  ultimaActualizacion: string;
}

export interface EventoOrden {
  tipoEvento: string;
  descripcion: string;
  actor: string;
  ocurridoEn: string;
}

export interface Alerta {
  tipoIncidencia: TipoIncidencia;
  nivelPrioridad: NivelPrioridad;
  descripcion: string;
}

export interface Orden {
  id: string;
  codigoOrden: string;
  comercio: Comercio;
  resumenPedido: string;
  estadoOrden: string;
  estadoPago: string;
  montoTotal: string;
  moneda: string;
  esDemostracion: boolean;
  fechaCreacion: string;
  pagos: Pago[];
  entrega: Entrega | null;
  eventos: EventoOrden[];
  alertas: Alerta[];
}
