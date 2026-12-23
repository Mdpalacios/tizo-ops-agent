// Envío de fotografías y dictados.

import type { Captura } from "@/types/gestion";
import { solicitar } from "./api";

export interface DatosCaptura {
  fotografia: Blob | null;
  audio: Blob | null;
  codigoOrden: string;
  descripcionOperador: string;
}

/** Elige el endpoint según lo que se capturó y envía los archivos. */
export function enviarCaptura({ fotografia, audio, codigoOrden, descripcionOperador }: DatosCaptura) {
  const formulario = new FormData();
  if (fotografia) formulario.set("fotografia", fotografia, "fotografia.jpg");
  if (audio) formulario.set("audio", audio, "dictado");
  if (codigoOrden.trim()) formulario.set("codigoOrden", codigoOrden.trim());
  if (descripcionOperador.trim()) formulario.set("descripcionOperador", descripcionOperador.trim());

  const tipo = fotografia && audio ? "mixta" : fotografia ? "fotografia" : "voz";
  return solicitar<Captura>(`/api/capturas/${tipo}`, { method: "POST", body: formulario });
}
