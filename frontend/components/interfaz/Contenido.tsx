"use client";

import { useEffect, useState, type ReactNode } from "react";
import { leerMensajeError } from "@/lib/servicios/api";
import { Boton } from "./Boton";
import { Aviso } from "./Elementos";

/** Indicador de carga. Si tarda, explica por qué. */
export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  const [tarda, setTarda] = useState(false);
  useEffect(() => {
    // El servidor gratuito de Render se apaga sin uso y tarda en despertar.
    const temporizador = setTimeout(() => setTarda(true), 6000);
    return () => clearTimeout(temporizador);
  }, []);
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-14 text-center text-tinta-suave">
      <span aria-hidden className="size-7 animate-spin rounded-full border-3 border-marca border-t-transparent" />
      <p>{tarda ? "El servidor se está iniciando. Puede tardar cerca de un minuto." : texto}</p>
    </div>
  );
}

interface Propiedades<Datos> {
  consulta: { data?: Datos; error?: unknown; mutate: () => unknown };
  children: (datos: Datos) => ReactNode;
}

/** Muestra carga, error con reintento o los datos, según el caso. */
export function Contenido<Datos>({ consulta, children }: Propiedades<Datos>) {
  if (consulta.data !== undefined) return <>{children(consulta.data)}</>;
  if (consulta.error) {
    return (
      <div className="space-y-3">
        <Aviso tono="error">{leerMensajeError(consulta.error)}</Aviso>
        <Boton variante="secundario" onClick={() => consulta.mutate()}>
          Intentar de nuevo
        </Boton>
      </div>
    );
  }
  return <Cargando />;
}
