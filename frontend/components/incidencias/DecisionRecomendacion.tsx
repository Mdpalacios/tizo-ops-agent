"use client";

import { useState } from "react";
import { Boton } from "@/components/interfaz/Boton";
import { Aviso, Campo, EtiquetaEstado, clasesControl } from "@/components/interfaz/Elementos";
import { enviar, leerMensajeError } from "@/lib/servicios/api";
import { useActualizarTodo, usePerfil } from "@/lib/servicios/consultas";
import { etiquetar } from "@/lib/utilidades/etiquetas";
import { formatearFecha } from "@/lib/utilidades/formato";
import type { Recomendacion } from "@/types/gestion";

/** Mensaje sugerido con botón para copiarlo. No se envía solo. */
function MensajeSugerido({ recomendacion }: { recomendacion: Recomendacion }) {
  const [copiado, setCopiado] = useState(false);
  if (!recomendacion.mensajeSugerido) return null;
  const destinatario = recomendacion.destinatarioMensaje;
  return (
    <div className="rounded-xl bg-fondo p-4">
      <p className="text-sm text-tinta-suave">
        Mensaje sugerido{destinatario && ` · ${etiquetar(destinatario)}`}
      </p>
      <p className="mt-1 whitespace-pre-line">{recomendacion.mensajeSugerido}</p>
      <button
        type="button"
        className="mt-1 min-h-11 font-semibold text-marca"
        onClick={() =>
          navigator.clipboard.writeText(recomendacion.mensajeSugerido ?? "").then(
            () => setCopiado(true),
            () => setCopiado(false),
          )
        }
      >
        {copiado ? "Copiado" : "Copiar mensaje"}
      </button>
    </div>
  );
}

/** Acción propuesta por la IA y la decisión de una persona sobre ella. */
export function DecisionRecomendacion({ recomendacion }: { recomendacion: Recomendacion }) {
  const actualizarTodo = useActualizarTodo();
  const { data: perfil } = usePerfil();
  const [rechazando, setRechazando] = useState(false);
  const [comentario, setComentario] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [mensajeError, setMensajeError] = useState("");
  const pendiente = recomendacion.estadoRecomendacion === "pendiente";

  async function decidir(decision: "aprobar" | "rechazar") {
    setOcupado(true);
    setMensajeError("");
    try {
      await enviar(`/api/recomendaciones/${recomendacion.id}/${decision}`, { comentario });
      await actualizarTodo();
    } catch (error) {
      setMensajeError(leerMensajeError(error));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-lg font-medium text-pretty">{recomendacion.accionRecomendada}</p>
        <EtiquetaEstado valor={recomendacion.estadoRecomendacion} />
      </div>
      <p className="max-w-prose text-tinta-suave">{recomendacion.justificacion}</p>
      <MensajeSugerido recomendacion={recomendacion} />

      {!pendiente && (
        <p className="text-tinta-suave">
          {etiquetar(recomendacion.estadoRecomendacion)} por {recomendacion.decididaPor},{" "}
          {formatearFecha(recomendacion.decididaEn)}
          {recomendacion.comentarioDecision && `: «${recomendacion.comentarioDecision}»`}
        </p>
      )}

      {pendiente && perfil?.rol === "analista" && (
        <div className="space-y-3">
          {rechazando && (
            <Campo etiqueta="¿Por qué la rechazas?">
              <textarea rows={2} maxLength={1000} value={comentario} onChange={(e) => setComentario(e.target.value)} className={clasesControl} />
            </Campo>
          )}
          {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
          <div className="grid grid-cols-2 gap-3 sm:flex">
            {rechazando ? (
              <>
                <Boton variante="peligro" ocupado={ocupado} disabled={comentario.trim().length < 3} onClick={() => decidir("rechazar")}>
                  Confirmar rechazo
                </Boton>
                <Boton variante="secundario" disabled={ocupado} onClick={() => setRechazando(false)}>
                  Volver
                </Boton>
              </>
            ) : (
              <>
                <Boton ocupado={ocupado} onClick={() => decidir("aprobar")}>
                  Aprobar
                </Boton>
                <Boton variante="secundario" disabled={ocupado} onClick={() => setRechazando(true)}>
                  Rechazar
                </Boton>
              </>
            )}
          </div>
          <p className="text-sm text-tinta-suave">
            Aprobar registra tu decisión y pone la incidencia en seguimiento. La acción la realizas tú.
          </p>
        </div>
      )}
    </div>
  );
}
