"use client";

import { useState } from "react";
import { TarjetaIncidencia } from "@/components/incidencias/TarjetaIncidencia";
import { Contenido } from "@/components/interfaz/Contenido";
import { VerMas } from "@/components/interfaz/VerMas";
import { Encabezado, Fichas, SinResultados } from "@/components/interfaz/Elementos";
import { useConsulta } from "@/lib/servicios/consultas";
import { etiquetasPrioridad } from "@/lib/utilidades/etiquetas";
import type { Incidencia } from "@/types/gestion";

/** Filtros de estado y su equivalente en la API. */
const filtrosEstado: Record<string, string> = {
  abiertas: "soloAbiertas=true",
  resueltas: "estado=resuelta",
  descartadas: "estado=descartada",
};

const opcionesEstado = { abiertas: "Abiertas", resueltas: "Resueltas", descartadas: "Descartadas" };
const opcionesPrioridad = { "": "Toda prioridad", ...etiquetasPrioridad };

/** Incidencias, de la más urgente a la menos urgente. */
export default function PaginaIncidencias() {
  const [estado, setEstado] = useState("abiertas");
  const [prioridad, setPrioridad] = useState("");
  const [limite, setLimite] = useState(100);
  const ruta = `/api/incidencias?${filtrosEstado[estado]}${prioridad && `&prioridad=${prioridad}`}&limite=${limite}`;
  const consulta = useConsulta<Incidencia[]>(ruta, 60);
  return (
    <>
      <Encabezado titulo="Incidencias" detalle="De la más a la menos urgente." />
      <div className="mb-5 space-y-2">
        <Fichas nombre="Estado" opciones={opcionesEstado} valor={estado} alCambiar={setEstado} />
        <Fichas nombre="Prioridad" opciones={opcionesPrioridad} valor={prioridad} alCambiar={setPrioridad} />
      </div>
      <Contenido consulta={consulta}>
        {(incidencias) =>
          incidencias.length === 0 ? (
            <SinResultados icono="listo" titulo={estado === "abiertas" && !prioridad ? "No hay incidencias abiertas" : "No hay incidencias aquí"}>
              Se crean al capturar un caso o cuando una orden se sale de lo normal.
            </SinResultados>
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
