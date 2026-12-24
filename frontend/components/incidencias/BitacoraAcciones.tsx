import Link from "next/link";
import { etiquetar } from "@/lib/utilidades/etiquetas";
import { formatearFecha } from "@/lib/utilidades/formato";
import type { RegistroAccion } from "@/types/gestion";

/** Convierte el detalle guardado en una frase. */
function describirDetalle({ tipoAccion, detalle }: RegistroAccion): string {
  if (tipoAccion === "incidencia_actualizada") {
    const cambios = [];
    if (detalle.estadoAnterior !== detalle.estadoNuevo)
      cambios.push(`Estado: ${etiquetar(detalle.estadoAnterior ?? "")} → ${etiquetar(detalle.estadoNuevo ?? "")}`);
    if (detalle.prioridadAnterior !== detalle.prioridadNueva)
      cambios.push(`Prioridad: ${detalle.prioridadAnterior} → ${detalle.prioridadNueva}`);
    if (detalle.nota) cambios.push(detalle.nota);
    return cambios.join(". ");
  }
  if (tipoAccion.startsWith("recomendacion_"))
    return [detalle.accion, detalle.comentario && `«${detalle.comentario}»`].filter(Boolean).join(" ");
  if (tipoAccion === "incidencia_registrada" || tipoAccion === "incidencia_detectada")
    return `${etiquetar(detalle.tipoIncidencia ?? "")}, prioridad ${detalle.nivelPrioridad}`;
  return detalle.resumen ?? detalle.titular ?? detalle.titulo ?? detalle.motivo ?? "";
}

/** Línea de tiempo de la auditoría. */
export function BitacoraAcciones({ acciones, conEnlaces = false }: { acciones: RegistroAccion[]; conEnlaces?: boolean }) {
  return (
    <ol className="divide-y divide-borde">
      {acciones.map((accion) => {
        const autor = accion.origen === "persona" ? accion.nombrePersona : accion.origen === "n8n" ? "n8n" : "Sistema";
        return (
          <li key={accion.id} className="py-3 first:pt-0 last:pb-0">
            <p className="font-medium">
              {etiquetar(accion.tipoAccion)}
              {accion.codigoOrden && <span className="font-normal text-tinta-suave"> · {accion.codigoOrden}</span>}
            </p>
            <p>{describirDetalle(accion)}</p>
            <p className="text-sm text-tinta-suave">
              {autor}, {formatearFecha(accion.creadoEn)}
            </p>
            {conEnlaces && accion.idIncidencia && (
              <Link href={`/incidencias/${accion.idIncidencia}`} className="inline-block py-1 font-medium text-marca underline-offset-4 hover:underline">
                Ver incidencia y evidencias
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}
