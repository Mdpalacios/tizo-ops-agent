"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Boton } from "@/components/interfaz/Boton";
import { Aviso, Encabezado, clasesControl } from "@/components/interfaz/Elementos";
import { enviar, leerMensajeError } from "@/lib/servicios/api";
import { usePerfil } from "@/lib/servicios/consultas";
import type { MensajeConversacion, RespuestaAsistente } from "@/types/gestion";

interface Turno extends MensajeConversacion {
  consultas?: string[];
}

const sugerencias = [
  "¿Qué debo atender primero?",
  "¿Qué pasa con la orden TZ-1025?",
  "¿Hay pagos que no cuadran?",
];
// La API acepta 20 mensajes y el último debe ser la pregunta.
const MAXIMO_TURNOS = 19;

/** Conversación con el asistente. Consulta registros; no los modifica. */
export default function PaginaAsistente() {
  const { data: perfil } = usePerfil();
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [pregunta, setPregunta] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [mensajeError, setMensajeError] = useState("");
  const final = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (turnos.length > 0) final.current?.scrollIntoView({ block: "end" });
  }, [turnos]);

  async function preguntar(texto: string) {
    const conversacion: Turno[] = [...turnos, { autor: "persona", texto }];
    setTurnos(conversacion);
    setPregunta("");
    setOcupado(true);
    setMensajeError("");
    try {
      const respuesta = await enviar<RespuestaAsistente>("/api/agente/consultar", {
        mensajes: conversacion.slice(-MAXIMO_TURNOS).map(({ autor, texto }) => ({ autor, texto: texto.slice(0, 4000) })),
      });
      setTurnos([...conversacion, { autor: "asistente", texto: respuesta.texto, consultas: respuesta.consultasRealizadas }]);
    } catch (error) {
      // La pregunta vuelve al campo para no tener que escribirla de nuevo.
      setTurnos(turnos);
      setPregunta(texto);
      setMensajeError(leerMensajeError(error));
    } finally {
      setOcupado(false);
    }
  }

  function enviarFormulario(evento: FormEvent) {
    evento.preventDefault();
    if (pregunta.trim() && !ocupado) preguntar(pregunta.trim());
  }

  if (perfil?.rol === "consulta") {
    return (
      <>
        <Encabezado titulo="Asistente" />
        <Aviso tono="atencion">Tu cuenta es de solo lectura. El asistente necesita el rol de analista.</Aviso>
      </>
    );
  }

  return (
    <>
      <Encabezado titulo="Asistente" detalle="Pregunta por órdenes, pagos, entregas o incidencias. Solo consulta, no cambia nada." />
      {turnos.length === 0 && (
        <div className="mb-4 flex flex-col items-start gap-2">
          {sugerencias.map((sugerencia) => (
            <Boton key={sugerencia} variante="secundario" onClick={() => preguntar(sugerencia)}>
              {sugerencia}
            </Boton>
          ))}
        </div>
      )}
      <div className="space-y-4" aria-live="polite">
        {turnos.map((turno, indice) => (
          <div key={indice} className={turno.autor === "persona" ? "ml-8 w-fit max-w-prose justify-self-end rounded-2xl bg-marca px-4 py-3 text-white" : "max-w-prose rounded-2xl border border-borde bg-superficie px-4 py-3"}>
            <p className="whitespace-pre-line">{turno.texto}</p>
            {turno.consultas && turno.consultas.length > 0 && (
              <p className="mt-2 text-sm text-tinta-suave">Registros consultados: {turno.consultas.join(", ")}</p>
            )}
          </div>
        ))}
        {ocupado && <p className="text-tinta-suave">Consultando los registros…</p>}
        {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
      </div>
      <form onSubmit={enviarFormulario} className="sticky bottom-20 mt-4 flex gap-3 bg-fondo py-3 lg:bottom-0">
        <input aria-label="Tu pregunta" placeholder="Escribe tu pregunta" value={pregunta} maxLength={2000} onChange={(e) => setPregunta(e.target.value)} className={clasesControl} />
        <Boton type="submit" ocupado={ocupado} disabled={!pregunta.trim()}>
          Enviar
        </Boton>
      </form>
      <div ref={final} />
    </>
  );
}
