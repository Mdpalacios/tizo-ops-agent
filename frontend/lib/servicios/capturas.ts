// Envío de fotografías y descripciones.

import type { Captura } from "@/types/gestion";
import { solicitar } from "./api";

export interface DatosCaptura {
  fotografia: Blob | null;
  codigoOrden: string;
  descripcionOperador: string;
}

/** Envía la fotografía, la descripción o ambas. */
export function enviarCaptura({ fotografia, codigoOrden, descripcionOperador }: DatosCaptura) {
  const formulario = new FormData();
  if (fotografia) formulario.set("fotografia", fotografia, "fotografia.jpg");
  if (codigoOrden.trim()) formulario.set("codigoOrden", codigoOrden.trim());
  if (descripcionOperador.trim()) formulario.set("descripcionOperador", descripcionOperador.trim());
  return solicitar<Captura>("/api/capturas", { method: "POST", body: formulario });
}
