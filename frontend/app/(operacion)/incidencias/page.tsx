"use client";

import { useState } from "react";
import { TarjetaIncidencia } from "@/components/incidencias/TarjetaIncidencia";
import { Contenido } from "@/components/interfaz/Contenido";
import { VerMas } from "@/components/interfaz/VerMas";
import { Encabezado, SinResultados, clasesControl } from "@/components/interfaz/Elementos";
import { useConsulta } from "@/lib/servicios/consultas";
import { etiquetasPrioridad } from "@/lib/utilidades/etiquetas";
import type { Incidencia } from "@/types/gestion";

/** Filtros de estado y su equivalente en la API. */
const filtrosEstado: Record<string, string> = {
  abiertas: "soloAbiertas=true",
  resueltas: "estado=resuelta",
  descartadas: "estado=descartada",
};

/** Incidencias, de la más urgente a la menos urgente. */
export default function PaginaIncidencias() {
  const [estado, setEstado] = useState("abiertas");
  const [prioridad, setPrioridad] = useState("");
  const [limite, setLimite] = useState(100);
  const ruta = `/api/incidencias?${filtrosEstado[estado]}${prioridad && `&prioridad=${prioridad}`}&limite=${limite}`;
  const consulta = useConsulta<Incidencia[]>(ruta, 60);
  return (
    <>
      <Encabezado titulo="Incidencias" detalle="Ordenadas por prioridad y antigüedad." />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-md">
        <select aria-label="Estado" value={estado} onChange={(e) => setEstado(e.target.value)} className={clasesControl}>
          <option value="abiertas">Abiertas</option>
          <option value="resueltas">Resueltas</option>
          <option value="descartadas">Descartadas</option>
        </select>
        <select aria-label="Prioridad" value={prioridad} onChange={(e) => setPrioridad(e.target.value)} className={clasesControl}>
          <option value="">Toda prioridad</option>
          {Object.entries(etiquetasPrioridad).map(([valor, texto]) => (
            <option key={valor} value={valor}>
              {texto}
            </option>
          ))}
        </select>
      </div>
      <Contenido consulta={consulta}>
        {(incidencias) =>
          incidencias.length === 0 ? (
            <SinResultados>No hay incidencias con estos filtros.</SinResultados>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                {incidencias.map((incidencia) => (
                  <TarjetaIncidencia key={incidencia.id} incidencia={incidencia} />
                ))}
              </div>
              {/* Las abiertas llegan completas. */}
              {estado !== "abiertas" && <VerMas cantidad={incidencias.length} limite={limite} alPedir={setLimite} />}
            </div>
          )
        }
      </Contenido>
    </>
  );
}
