// Piezas visuales pequeñas que comparten todas las pantallas.

import Link from "next/link";
import type { ReactNode } from "react";
import { etiquetar, etiquetasPrioridad } from "@/lib/utilidades/etiquetas";
import type { NivelPrioridad } from "@/types/operacion";
import { Icono, type NombreIcono } from "./Icono";

const coloresPrioridad: Record<NivelPrioridad, string> = {
  critica: "bg-critica text-white",
  alta: "bg-alta text-tinta",
  media: "bg-marca-clara text-marca",
  baja: "bg-fondo text-tinta-suave",
};

/** Prioridad con texto: el color nunca es la única señal. */
export function EtiquetaPrioridad({ nivel }: { nivel: NivelPrioridad }) {
  return (
    <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${coloresPrioridad[nivel]}`}>
      {etiquetasPrioridad[nivel]}
    </span>
  );
}

/** Estado neutro de una orden, pago, entrega o incidencia. */
export function EtiquetaEstado({ valor }: { valor: string }) {
  return (
    <span className="shrink-0 rounded-full border border-borde px-3 py-1 text-sm text-tinta-suave">{etiquetar(valor)}</span>
  );
}

interface PropiedadesEncabezado {
  titulo: string;
  detalle?: ReactNode;
  accion?: ReactNode;
  volver?: { ruta: string; texto: string };
}

/** Título de la pantalla, con regreso a la lista y una acción opcional. */
export function Encabezado({ titulo, detalle, accion, volver }: PropiedadesEncabezado) {
  return (
    <header className="mb-5">
      {volver && (
        <Link href={volver.ruta} className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 pr-3 font-medium text-tinta-suave hover:text-tinta">
          <Icono nombre="volver" className="size-5" />
          {volver.texto}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-balance">{titulo}</h1>
          {detalle && <div className="mt-1 max-w-prose text-tinta-suave">{detalle}</div>}
        </div>
        {accion}
      </div>
    </header>
  );
}

/** Bloque para agrupar contenido relacionado. */
export function Bloque({ titulo, children, className = "" }: { titulo?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl bg-superficie p-5 ${className}`}>
      {titulo && <h2 className="mb-3 text-lg font-semibold">{titulo}</h2>}
      {children}
    </section>
  );
}

type TonoAviso = "error" | "atencion" | "exito";
const coloresAviso: Record<TonoAviso, string> = {
  error: "bg-critica-clara text-critica",
  atencion: "bg-atencion-clara text-atencion",
  exito: "bg-exito-clara text-exito",
};

/** Mensaje destacado. Los lectores de pantalla lo anuncian. */
export function Aviso({ tono, children }: { tono: TonoAviso; children: ReactNode }) {
  return (
    <div role={tono === "error" ? "alert" : "status"} className={`rounded-2xl px-4 py-3 ${coloresAviso[tono]}`}>
      {children}
    </div>
  );
}

interface PropiedadesVacio {
  icono: NombreIcono;
  titulo: string;
  children?: ReactNode;
}

/** Lista vacía: dice qué significa y qué se puede hacer. */
export function SinResultados({ icono, titulo, children }: PropiedadesVacio) {
  return (
    <div className="flex flex-col items-center rounded-3xl bg-superficie px-6 py-10 text-center">
      <span className="mb-3 grid size-14 place-items-center rounded-full bg-turquesa">
        <Icono nombre={icono} className="size-7" />
      </span>
      <p className="text-lg font-semibold">{titulo}</p>
      {children && <div className="mt-1 max-w-sm text-tinta-suave">{children}</div>}
    </div>
  );
}

/** Campo de formulario con su etiqueta. */
export function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-medium">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-sm text-tinta-suave">{ayuda}</span>}
    </label>
  );
}

/** Clases de los controles de formulario. 16 px evita el zoom en iPhone. */
export const clasesControl =
  "min-h-12 w-full rounded-2xl border border-borde bg-superficie px-4 py-2.5 text-base placeholder:text-tinta-suave focus:border-tinta";

const clasesFicha = "min-h-11 shrink-0 rounded-full border px-4 font-medium whitespace-nowrap transition-colors";

/** Botón corto que se marca y se desmarca. */
export function Ficha({ activa, alPulsar, children }: { activa: boolean; alPulsar: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      onClick={alPulsar}
      className={`${clasesFicha} ${activa ? "border-tinta bg-tinta text-white" : "border-borde bg-superficie hover:border-tinta"}`}
    >
      {children}
    </button>
  );
}

interface PropiedadesFichas {
  nombre: string;
  opciones: Record<string, string>;
  valor: string;
  alCambiar: (valor: string) => void;
}

/** Filtro de una sola opción, a un toque. En el celular se desliza de lado. */
export function Fichas({ nombre, opciones, valor, alCambiar }: PropiedadesFichas) {
  return (
    <div role="group" aria-label={nombre} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">
      {Object.entries(opciones).map(([clave, texto]) => (
        <Ficha key={clave} activa={clave === valor} alPulsar={() => alCambiar(clave)}>
          {texto}
        </Ficha>
      ))}
    </div>
  );
}

/** Avance de un recorrido corto. */
export function Pasos({ pasos, actual }: { pasos: string[]; actual: number }) {
  return (
    <ol className="mb-5 flex gap-2">
      {pasos.map((paso, indice) => (
        <li key={paso} aria-current={indice === actual ? "step" : undefined} className="flex-1">
          <span aria-hidden className={`block h-1.5 rounded-full ${indice <= actual ? "bg-tinta" : "bg-borde"}`} />
          <span className={`mt-1.5 block text-sm ${indice === actual ? "font-semibold" : "text-tinta-suave"}`}>{paso}</span>
        </li>
      ))}
    </ol>
  );
}
