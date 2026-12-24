import Link from "next/link";
import { EtiquetaEstado, EtiquetaPrioridad } from "@/components/interfaz/Elementos";
import { etiquetar } from "@/lib/utilidades/etiquetas";
import { formatearMonto } from "@/lib/utilidades/formato";
import type { Orden } from "@/types/operacion";

/** Orden con su situación de pago, entrega y alertas. */
export function TarjetaOrden({ orden }: { orden: Orden }) {
  return (
    <Link href={`/ordenes/${orden.codigoOrden}`} className="block rounded-2xl border border-borde bg-superficie p-4 hover:border-marca">
      <span className="flex items-start justify-between gap-3">
        <span>
          <span className="block text-lg font-semibold tabular-nums">{orden.codigoOrden}</span>
          <span className="text-tinta-suave">
            {orden.comercio.nombreComercio} · {orden.comercio.ciudad}
          </span>
        </span>
        <EtiquetaEstado valor={orden.estadoOrden} />
      </span>
      <span className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
        <span className="tabular-nums">{formatearMonto(orden.montoTotal, orden.moneda)}</span>
        <span>
          <span className="text-tinta-suave">Pago</span> {etiquetar(orden.estadoPago)}
        </span>
        <span>
          <span className="text-tinta-suave">Entrega</span> {orden.entrega ? etiquetar(orden.entrega.estadoEntrega) : "Sin registro"}
        </span>
      </span>
      {orden.alertas.map((alerta) => (
        <span key={alerta.tipoIncidencia} className="mt-3 flex items-start gap-2 border-t border-borde pt-3">
          <EtiquetaPrioridad nivel={alerta.nivelPrioridad} />
          <span>{alerta.descripcion}</span>
        </span>
      ))}
    </Link>
  );
}
