// Piezas visuales pequeñas que comparten todas las pantallas.

import type { ReactNode } from "react";
import { etiquetar, etiquetasPrioridad } from "@/lib/utilidades/etiquetas";
import type { NivelPrioridad } from "@/types/operacion";

const coloresPrioridad: Record<NivelPrioridad, string> = {
  critica: "bg-critica-clara text-critica",
  alta: "bg-alta-clara text-alta",
  media: "bg-media-clara text-media",
  baja: "bg-baja-clara text-baja",
};

/** Prioridad con texto: el color nunca es la única señal. */
export function EtiquetaPrioridad({ nivel }: { nivel: NivelPrioridad }) {
  return (
    <span className={`shrink-0 rounded-md px-2 py-1 text-sm font-semibold ${coloresPrioridad[nivel]}`}>
      {etiquetasPrioridad[nivel]}
    </span>
  );
}

/** Estado neutro de una orden, pago, entrega o incidencia. */
export function EtiquetaEstado({ valor }: { valor: string }) {
  return (
    <span className="shrink-0 rounded-md border border-borde bg-fondo px-2 py-1 text-sm text-tinta-suave">
      {etiquetar(valor)}
    </span>
  );
}

/** Título de la pantalla con una acción opcional. */
export function Encabezado({ titulo, detalle, accion }: { titulo: string; detalle?: ReactNode; accion?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-balance sm:text-3xl">{titulo}</h1>
        {detalle && <p className="mt-1 max-w-prose text-tinta-suave">{detalle}</p>}
      </div>
      {accion}
    </header>
  );
}

/** Bloque con borde para agrupar contenido relacionado. */
export function Bloque({ titulo, children, className = "" }: { titulo?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-borde bg-superficie p-4 sm:p-5 ${className}`}>
      {titulo && <h2 className="mb-3 text-lg font-semibold">{titulo}</h2>}
      {children}
    </section>
  );
}

type TonoAviso = "error" | "atencion" | "exito";
const coloresAviso: Record<TonoAviso, string> = {
  error: "bg-critica-clara text-critica",
  atencion: "bg-media-clara text-media",
  exito: "bg-marca-clara text-marca-oscura",
};

/** Mensaje destacado. Los lectores de pantalla lo anuncian. */
export function Aviso({ tono, children }: { tono: TonoAviso; children: ReactNode }) {
  return (
    <div role={tono === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-3 ${coloresAviso[tono]}`}>
      {children}
    </div>
  );
}

/** Texto cuando una lista no tiene elementos. */
export function SinResultados({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-borde px-4 py-10 text-center text-tinta-suave">{children}</p>
  );
}

/** Campo de formulario con su etiqueta. */
export function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-sm text-tinta-suave">{ayuda}</span>}
    </label>
  );
}

/** Clases de los controles de formulario. 16 px evita el zoom en iPhone. */
export const clasesControl =
  "min-h-12 w-full rounded-xl border border-borde bg-superficie px-3 py-2 text-base placeholder:text-tinta-suave/70";
