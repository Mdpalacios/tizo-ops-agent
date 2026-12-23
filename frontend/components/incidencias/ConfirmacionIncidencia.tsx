"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Boton } from "@/components/interfaz/Boton";
import { Aviso, Bloque, Campo, clasesControl } from "@/components/interfaz/Elementos";
import { enviar, leerMensajeError } from "@/lib/servicios/api";
import { useActualizarTodo } from "@/lib/servicios/consultas";
import { etiquetasPrioridad, etiquetasTipo, prioridades, tiposIncidencia } from "@/lib/utilidades/etiquetas";
import type { Analisis, Incidencia } from "@/types/gestion";
import { VistaAnalisis } from "./VistaAnalisis";

/**
 * Muestra un análisis nuevo y permite corregir la clasificación antes de
 * registrarla. Hasta que la persona confirma, no existe ninguna incidencia.
 */
export function ConfirmacionIncidencia({ analisis }: { analisis: Analisis }) {
  const enrutador = useRouter();
  const actualizarTodo = useActualizarTodo();
  const { resultado } = analisis;
  const [tipoIncidencia, setTipoIncidencia] = useState(resultado.tipoIncidencia);
  const [nivelPrioridad, setNivelPrioridad] = useState(resultado.nivelPrioridad);
  const [descripcion, setDescripcion] = useState(resultado.resumen);
  const [ocupado, setOcupado] = useState(false);
  const [mensajeError, setMensajeError] = useState("");

  async function registrarIncidencia() {
    setOcupado(true);
    setMensajeError("");
    try {
      const incidencia = await enviar<Incidencia>("/api/incidencias", {
        idAnalisis: analisis.id,
        tipoIncidencia,
        nivelPrioridad,
        descripcion,
      });
      actualizarTodo();
      enrutador.push(`/incidencias/${incidencia.id}`);
    } catch (error) {
      setMensajeError(leerMensajeError(error));
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      <Bloque titulo={`Análisis · ${resultado.codigoOrden ?? "sin orden identificada"}`}>
        {!resultado.hayIncidencia && (
          <div className="mb-4">
            <Aviso tono="exito">La IA no encontró un problema. Regístralo solo si tú ves uno.</Aviso>
          </div>
        )}
        <VistaAnalisis analisis={analisis} />
      </Bloque>
      <Bloque titulo="Acción recomendada">
        <p className="text-lg font-medium text-pretty">{resultado.recomendacion}</p>
        <p className="mt-2 text-tinta-suave">Podrás aprobarla o rechazarla después de registrar la incidencia.</p>
      </Bloque>
      <Bloque titulo="Confirma antes de registrar">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Tipo de incidencia">
              <select value={tipoIncidencia} onChange={(e) => setTipoIncidencia(e.target.value as typeof tipoIncidencia)} className={clasesControl}>
                {tiposIncidencia.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {etiquetasTipo[tipo]}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Prioridad">
              <select value={nivelPrioridad} onChange={(e) => setNivelPrioridad(e.target.value as typeof nivelPrioridad)} className={clasesControl}>
                {prioridades.map((nivel) => (
                  <option key={nivel} value={nivel}>
                    {etiquetasPrioridad[nivel]}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <Campo etiqueta="Descripción">
            <textarea rows={3} maxLength={2000} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} className={clasesControl} />
          </Campo>
          {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
          <Boton ocupado={ocupado} disabled={descripcion.trim().length < 5} onClick={registrarIncidencia} className="w-full sm:w-auto">
            Registrar incidencia
          </Boton>
        </div>
      </Bloque>
    </div>
  );
}
