"use client";

import { useState } from "react";
import { Boton } from "@/components/interfaz/Boton";
import { Aviso, Bloque, Campo, clasesControl } from "@/components/interfaz/Elementos";
import { enviar, leerMensajeError } from "@/lib/servicios/api";
import { etiquetar } from "@/lib/utilidades/etiquetas";
import type { Analisis, Captura, DatosFotografia } from "@/types/gestion";

/** Lo que el modelo de visión leyó en la fotografía. */
function LecturaFotografia({ datos }: { datos: DatosFotografia }) {
  const campos = [
    ["Tipo", etiquetar(datos.tipo_documento)],
    ["Monto", [datos.moneda_visible, datos.monto_visible].filter(Boolean).join(" ")],
    ["Referencia", datos.referencia_visible],
  ].filter(([, valor]) => valor);
  return (
    <div className="space-y-3">
      {!datos.es_legible && (
        <Aviso tono="atencion">La fotografía no se lee bien. Puedes empezar de nuevo y tomar otra.</Aviso>
      )}
      <p>{datos.descripcion_visual}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {campos.map(([nombre, valor]) => (
          <div key={nombre} className="contents">
            <dt className="text-tinta-suave">{nombre}</dt>
            <dd className="font-medium break-words">{valor}</dd>
          </div>
        ))}
      </dl>
      {datos.texto_extraido && (
        <details>
          <summary className="cursor-pointer py-1 font-medium text-marca">Ver el texto completo</summary>
          <p className="mt-1 rounded-xl bg-fondo p-3 whitespace-pre-line break-words">{datos.texto_extraido}</p>
        </details>
      )}
    </div>
  );
}

interface Propiedades {
  captura: Captura;
  alAnalizar: (analisis: Analisis) => void;
}

/** Permite corregir la orden y el dictado antes de pedir el análisis. */
export function RevisionCaptura({ captura, alAnalizar }: Propiedades) {
  const [codigoOrden, setCodigoOrden] = useState(captura.codigoOrdenDetectado ?? "");
  const [transcripcion, setTranscripcion] = useState(captura.transcripcionVoz ?? "");
  const [nota, setNota] = useState(captura.descripcionOperador ?? "");
  const [ocupado, setOcupado] = useState(false);
  const [mensajeError, setMensajeError] = useState("");

  async function analizar() {
    setOcupado(true);
    setMensajeError("");
    try {
      const analisis = await enviar<Analisis>("/api/agente/analizar", {
        idCaptura: captura.id,
        codigoOrden,
        transcripcionCorregida: captura.transcripcionVoz === null ? null : transcripcion,
        descripcionOperador: nota,
      });
      alAnalizar(analisis);
      window.scrollTo({ top: 0 });
    } catch (error) {
      setMensajeError(leerMensajeError(error));
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      {captura.codigosEnConflicto.length > 0 && (
        <Aviso tono="atencion">
          Se detectaron varios códigos: {captura.codigosEnConflicto.join(", ")}. Comprueba cuál corresponde.
        </Aviso>
      )}
      <Bloque>
        <div className="space-y-4">
          <Campo etiqueta="Código de orden" ayuda={captura.codigoOrdenDetectado ? undefined : "No se detectó ningún código. Escríbelo si lo conoces."}>
            <input value={codigoOrden} onChange={(e) => setCodigoOrden(e.target.value)} maxLength={20} placeholder="TZ-1024" autoCapitalize="characters" autoComplete="off" className={clasesControl} />
          </Campo>
          {captura.transcripcionVoz !== null && (
            <Campo etiqueta="Dictado transcrito">
              <textarea rows={4} maxLength={4000} value={transcripcion} onChange={(e) => setTranscripcion(e.target.value)} className={clasesControl} />
            </Campo>
          )}
          <Campo etiqueta="Nota">
            <textarea rows={2} maxLength={2000} value={nota} onChange={(e) => setNota(e.target.value)} className={clasesControl} />
          </Campo>
        </div>
      </Bloque>
      {captura.datosFotografia && (
        <Bloque titulo="Lectura de la fotografía">
          <LecturaFotografia datos={captura.datosFotografia} />
        </Bloque>
      )}
      {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
      <Boton ocupado={ocupado} onClick={analizar} className="w-full">
        {ocupado ? "Comparando con los registros…" : "Analizar con IA"}
      </Boton>
    </div>
  );
}
