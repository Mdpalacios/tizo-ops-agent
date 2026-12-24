import Link from "next/link";
import { EtiquetaEstado, EtiquetaPrioridad } from "@/components/interfaz/Elementos";
import { etiquetasTipo } from "@/lib/utilidades/etiquetas";
import { formatearAntiguedad } from "@/lib/utilidades/formato";
import type { Incidencia } from "@/types/gestion";

/** Resumen de una incidencia dentro de una lista. */
export function TarjetaIncidencia({ incidencia }: { incidencia: Incidencia }) {
  return (
    <Link href={`/incidencias/${incidencia.id}`} className="block rounded-2xl border border-borde bg-superficie p-4 hover:border-marca">
      <span className="flex items-start justify-between gap-3">
        <span>
          <span className="block font-semibold">{etiquetasTipo[incidencia.tipoIncidencia]}</span>
          <span className="text-tinta-suave">
            {incidencia.codigoOrden ?? "Sin orden"}
            {incidencia.nombreComercio && ` · ${incidencia.nombreComercio}`}
          </span>
        </span>
        <EtiquetaPrioridad nivel={incidencia.nivelPrioridad} />
      </span>
      <span className="mt-2 line-clamp-2">{incidencia.descripcion}</span>
      <span className="mt-3 flex items-center justify-between gap-3 text-sm text-tinta-suave">
        <EtiquetaEstado valor={incidencia.estadoIncidencia} />
        {formatearAntiguedad(incidencia.creadaEn)}
      </span>
    </Link>
  );
}
