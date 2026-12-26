"use client";

import Link from "next/link";
import { useState } from "react";
import { DecisionRecomendacion } from "@/components/incidencias/DecisionRecomendacion";
import { Contenido } from "@/components/interfaz/Contenido";
import { VerMas } from "@/components/interfaz/VerMas";
import { Bloque, Encabezado, Fichas, SinResultados } from "@/components/interfaz/Elementos";
import { useConsulta } from "@/lib/servicios/consultas";
import { etiquetasTipo } from "@/lib/utilidades/etiquetas";
import type { Recomendacion } from "@/types/gestion";

const opcionesEstado = { pendiente: "Pendientes", aprobada: "Aprobadas", rechazada: "Rechazadas" };

/** Acciones sugeridas que esperan una decisión, o ya decididas. */
export default function PaginaRecomendaciones() {
  const [estado, setEstado] = useState("pendiente");
  const [limite, setLimite] = useState(100);
  const consulta = useConsulta<Recomendacion[]>(`/api/recomendaciones?estado=${estado}&limite=${limite}`, 60);
  return (
    <>
      <Encabezado titulo="Por decidir" detalle="Acciones sugeridas que esperan tu decisión. Ninguna se ejecuta sola." />
      <div className="mb-5">
        <Fichas nombre="Estado" opciones={opcionesEstado} valor={estado} alCambiar={setEstado} />
      </div>
      <Contenido consulta={consulta}>
        {(recomendaciones) =>
          recomendaciones.length === 0 ? (
            <SinResultados icono="decisiones" titulo={estado === "pendiente" ? "No tienes decisiones pendientes" : "No hay acciones aquí"}>
              Al analizar una incidencia, la acción sugerida llega a esta lista.
            </SinResultados>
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
