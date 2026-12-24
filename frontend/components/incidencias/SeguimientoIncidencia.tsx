"use client";

import { useState } from "react";
import { Boton } from "@/components/interfaz/Boton";
import { Aviso, Campo, clasesControl } from "@/components/interfaz/Elementos";
import { enviar, leerMensajeError } from "@/lib/servicios/api";
import { useActualizarTodo } from "@/lib/servicios/consultas";
import { etiquetasPrioridad, prioridades } from "@/lib/utilidades/etiquetas";
import type { Incidencia } from "@/types/gestion";
import type { NivelPrioridad } from "@/types/operacion";

/** Cambio de prioridad y cierre con nota de resolución. */
export function SeguimientoIncidencia({ incidencia }: { incidencia: Incidencia }) {
  const actualizarTodo = useActualizarTodo();
  const [nota, setNota] = useState("");
  const [prioridad, setPrioridad] = useState<NivelPrioridad>(incidencia.nivelPrioridad);
  const [ocupado, setOcupado] = useState(false);
  const [mensajeError, setMensajeError] = useState("");
  const sinNota = nota.trim().length === 0;

  async function guardar(cambio: Record<string, string>) {
    setOcupado(true);
    setMensajeError("");
    try {
      await enviar(`/api/incidencias/${incidencia.id}`, cambio, "PATCH");
      await actualizarTodo();
    } catch (error) {
      setMensajeError(leerMensajeError(error));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      <Campo etiqueta="Prioridad">
        <select
          value={prioridad}
          disabled={ocupado}
          onChange={(evento) => setPrioridad(evento.target.value as NivelPrioridad)}
          className={clasesControl}
        >
          {prioridades.map((nivel) => (
            <option key={nivel} value={nivel}>
              {etiquetasPrioridad[nivel]}
            </option>
          ))}
        </select>
      </Campo>
      {prioridad !== incidencia.nivelPrioridad && (
        <Boton variante="secundario" ocupado={ocupado} onClick={() => guardar({ nivelPrioridad: prioridad })}>
          Guardar prioridad
        </Boton>
      )}
      <Campo etiqueta="Nota de resolución" ayuda="Obligatoria para cerrar la incidencia.">
        <textarea rows={3} maxLength={2000} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Qué se hizo y cómo quedó" className={clasesControl} />
      </Campo>
      {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
      <div className="grid grid-cols-2 gap-3 sm:flex">
        <Boton ocupado={ocupado} disabled={sinNota} onClick={() => guardar({ estadoIncidencia: "resuelta", nota })}>
          Resolver
        </Boton>
        <Boton variante="secundario" disabled={ocupado || sinNota} onClick={() => guardar({ estadoIncidencia: "descartada", nota })}>
          Descartar
        </Boton>
      </div>
    </div>
  );
}
