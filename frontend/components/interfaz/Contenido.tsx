"use client";

import { useEffect, useState, type ReactNode } from "react";
import { leerMensajeError } from "@/lib/servicios/api";
import { Boton } from "./Boton";
import { Aviso } from "./Elementos";

/** Silueta del contenido mientras carga. Si tarda, explica por qué. */
export function Cargando() {
  const [tarda, setTarda] = useState(false);
  useEffect(() => {
    // El servidor gratuito de Render se apaga sin uso y tarda en despertar.
    const temporizador = setTimeout(() => setTarda(true), 6000);
    return () => clearTimeout(temporizador);
  }, []);
  return (
    <div role="status">
      <p className={tarda ? "mb-4 text-tinta-suave" : "sr-only"}>
        {tarda ? "El servidor se está iniciando. Puede tardar cerca de un minuto." : "Cargando…"}
      </p>
      <div aria-hidden className="animate-pulse space-y-4">
        <div className="h-9 w-48 rounded-full bg-borde" />
        <div className="h-36 rounded-3xl bg-borde/70" />
        <div className="h-24 rounded-3xl bg-borde/70" />
        <div className="h-24 rounded-3xl bg-borde/70" />
      </div>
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
