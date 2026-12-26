"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Boton } from "@/components/interfaz/Boton";
import { Aviso, Bloque, Campo, clasesControl } from "@/components/interfaz/Elementos";
import { enviar, leerMensajeError } from "@/lib/servicios/api";
import { useActualizarTodo } from "@/lib/servicios/consultas";
import { olvidarBorradores } from "@/lib/utilidades/borrador";
import type { Incidencia } from "@/types/gestion";
import type { NivelPrioridad, TipoIncidencia } from "@/types/operacion";
import { CamposClasificacion } from "./CamposClasificacion";

/** Registra una incidencia sin analizarla, con lo que ya se haya escrito en la captura. */
export function RegistroManual({ codigoInicial, descripcionInicial }: { codigoInicial: string; descripcionInicial: string }) {
  const enrutador = useRouter();
  const actualizarTodo = useActualizarTodo();
  const [abierto, setAbierto] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [tipoIncidencia, setTipoIncidencia] = useState<TipoIncidencia>("otra");
  const [nivelPrioridad, setNivelPrioridad] = useState<NivelPrioridad>("media");
  const [ocupado, setOcupado] = useState(false);
  const [mensajeError, setMensajeError] = useState("");

  function abrir() {
    setCodigo(codigoInicial);
    setDescripcion(descripcionInicial);
    setAbierto(true);
  }

  async function registrar() {
    setOcupado(true);
    setMensajeError("");
    try {
      const incidencia = await enviar<Incidencia>("/api/incidencias/manual", {
        codigoOrden: codigo,
        tipoIncidencia,
        nivelPrioridad,
        descripcion,
      });
      olvidarBorradores();
      actualizarTodo();
      enrutador.push(`/incidencias/${incidencia.id}`);
    } catch (error) {
      setMensajeError(leerMensajeError(error));
      setOcupado(false);
    }
  }

  if (!abierto) {
    return (
      <Boton variante="texto" onClick={abrir} className="w-full">
        Registrar sin análisis
      </Boton>
    );
  }
  return (
    <Bloque titulo="Registrar sin análisis">
      <div className="space-y-4">
        <Campo etiqueta="Código de orden (opcional)">
          <input value={codigo} onChange={(e) => setCodigo(e.target.value)} maxLength={20} placeholder="TZ-1024" autoCapitalize="characters" autoComplete="off" className={clasesControl} />
        </Campo>
        <CamposClasificacion tipo={tipoIncidencia} prioridad={nivelPrioridad} alCambiarTipo={setTipoIncidencia} alCambiarPrioridad={setNivelPrioridad} />
        <Campo etiqueta="Descripción" ayuda="La fotografía no se adjunta en este registro.">
          <textarea rows={3} maxLength={2000} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} className={clasesControl} />
        </Campo>
        {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
        <Boton ocupado={ocupado} disabled={descripcion.trim().length < 5} onClick={registrar}>
          Registrar incidencia
        </Boton>
      </div>
    </Bloque>
  );
}
