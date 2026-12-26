"use client";

import { Boton } from "@/components/interfaz/Boton";
import { Aviso, Bloque } from "@/components/interfaz/Elementos";
import { leerMensajeError } from "@/lib/servicios/api";
import { useConsulta } from "@/lib/servicios/consultas";
import { formatearFecha } from "@/lib/utilidades/formato";
import type { Captura } from "@/types/gestion";

/** Reportes enviados desde el campo que todavía nadie ha convertido en incidencia. */
export function ReportesCampo({ alRevisar }: { alRevisar: (captura: Captura) => void }) {
  const { data, error } = useConsulta<Captura[]>("/api/capturas/reportes", 60);
  if (!data) return error ? <Aviso tono="error">{leerMensajeError(error)}</Aviso> : null;
  if (data.length === 0) return null;
  return (
    <Bloque titulo={`Reportes de campo por revisar (${data.length})`}>
      <ul className="divide-y divide-borde">
        {data.map((reporte) => (
          <li key={reporte.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="line-clamp-2 break-words">{reporte.descripcionOperador ?? reporte.datosFotografia?.descripcion_visual}</p>
              <p className="text-sm text-tinta-suave">
                {reporte.codigoOrdenDetectado ?? "Sin código"} · {formatearFecha(reporte.creadoEn)}
              </p>
            </div>
            <Boton variante="secundario" onClick={() => alRevisar(reporte)}>
              Revisar
            </Boton>
          </li>
        ))}
      </ul>
    </Bloque>
  );
}
