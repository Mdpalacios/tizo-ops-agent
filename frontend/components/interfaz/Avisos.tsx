"use client";

import Link from "next/link";
import { useState } from "react";
import { enviar } from "@/lib/servicios/api";
import { useConsulta } from "@/lib/servicios/consultas";
import { useCerrarConEscape } from "@/lib/utilidades/escape";
import { formatearAntiguedad } from "@/lib/utilidades/formato";
import type { Notificacion } from "@/types/gestion";

/** Campana con los avisos que entrega n8n. Se actualiza cada minuto. */
export function Avisos() {
  const [abierto, setAbierto] = useState(false);
  const { data: avisos = [], mutate } = useConsulta<Notificacion[]>("/api/notificaciones", 60);
  const sinLeer = avisos.filter((aviso) => !aviso.leidaEn).length;

  useCerrarConEscape(abierto, () => {
    setAbierto(false);
    mutate();
  });

  async function alternar() {
    setAbierto(!abierto);
    if (!abierto && sinLeer > 0) {
      await enviar("/api/notificaciones/leidas").catch(() => undefined);
    }
    // Al cerrar se actualiza la lista: mientras está abierta se ve qué era nuevo.
    if (abierto) mutate();
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={alternar}
        aria-expanded={abierto}
        aria-label={sinLeer ? `Avisos: ${sinLeer} sin leer` : "Avisos"}
        className="relative grid size-12 place-items-center rounded-xl border border-borde bg-superficie"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 5h4" />
        </svg>
        {sinLeer > 0 && (
          <span aria-hidden className="absolute -top-1 -right-1 grid min-w-6 place-items-center rounded-full bg-critica px-1 text-sm font-semibold text-white">
            {sinLeer}
          </span>
        )}
      </button>
      {abierto && (
        <div className="absolute right-0 z-20 mt-2 max-h-[65vh] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-borde bg-superficie shadow-lg">
          {avisos.length === 0 && <p className="p-5 text-tinta-suave">Todavía no hay avisos.</p>}
          <ul className="divide-y divide-borde">
            {avisos.map((aviso) => (
              <li key={aviso.id} className={aviso.leidaEn ? "" : "bg-marca-clara"}>
                <Link href={aviso.idIncidencia ? `/incidencias/${aviso.idIncidencia}` : "/inicio"} onClick={() => setAbierto(false)} className="block px-4 py-3">
                  <span className="block font-semibold">{aviso.titulo}</span>
                  <span className="line-clamp-2 text-tinta-suave">{aviso.mensaje}</span>
                  <span className="text-sm text-tinta-suave">{formatearAntiguedad(aviso.creadaEn)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
