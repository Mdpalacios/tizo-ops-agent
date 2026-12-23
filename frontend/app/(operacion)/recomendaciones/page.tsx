"use client";

import Link from "next/link";
import { useState } from "react";
import { DecisionRecomendacion } from "@/components/incidencias/DecisionRecomendacion";
import { Contenido } from "@/components/interfaz/Contenido";
import { VerMas } from "@/components/interfaz/VerMas";
import { Bloque, Encabezado, SinResultados, clasesControl } from "@/components/interfaz/Elementos";
import { useConsulta } from "@/lib/servicios/consultas";
import { etiquetasTipo } from "@/lib/utilidades/etiquetas";
import type { Recomendacion } from "@/types/gestion";

/** Acciones sugeridas que esperan una decisión, o ya decididas. */
export default function PaginaRecomendaciones() {
  const [estado, setEstado] = useState("pendiente");
  const [limite, setLimite] = useState(100);
  const consulta = useConsulta<Recomendacion[]>(`/api/recomendaciones?estado=${estado}&limite=${limite}`, 60);
  return (
    <>
      <Encabezado titulo="Recomendaciones" detalle="La IA propone, tú decides. Ninguna acción se ejecuta sola." />
      <select aria-label="Estado" value={estado} onChange={(e) => setEstado(e.target.value)} className={`${clasesControl} mb-4 sm:max-w-xs`}>
        <option value="pendiente">Por decidir</option>
        <option value="aprobada">Aprobadas</option>
        <option value="rechazada">Rechazadas</option>
      </select>
      <Contenido consulta={consulta}>
        {(recomendaciones) =>
          recomendaciones.length === 0 ? (
            <SinResultados>No hay recomendaciones en este estado.</SinResultados>
          ) : (
            <div className="space-y-4">
              {recomendaciones.map((recomendacion) => (
                <Bloque key={recomendacion.id}>
                  {recomendacion.incidencia && (
                    <Link href={`/incidencias/${recomendacion.idIncidencia}`} className="mb-2 inline-block py-1 font-semibold text-marca underline-offset-4 hover:underline">
                      {recomendacion.incidencia.codigoOrden ?? "Sin orden"} · {etiquetasTipo[recomendacion.incidencia.tipoIncidencia]}
                    </Link>
                  )}
                  <DecisionRecomendacion recomendacion={recomendacion} />
                </Bloque>
              ))}
              {estado !== "pendiente" && <VerMas cantidad={recomendaciones.length} limite={limite} alPedir={setLimite} />}
            </div>
          )
        }
      </Contenido>
    </>
  );
}
