"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Boton } from "@/components/interfaz/Boton";
import { Aviso, Encabezado, clasesControl } from "@/components/interfaz/Elementos";
import { Icono } from "@/components/interfaz/Icono";
import { enviar, leerMensajeError } from "@/lib/servicios/api";
import { usePerfil } from "@/lib/servicios/consultas";
import type { MensajeConversacion, RespuestaAsistente } from "@/types/gestion";

interface Turno extends MensajeConversacion {
  consultas?: string[];
}

const sugerencias = [
  "¿Qué debo atender primero?",
  "¿Qué entregas van retrasadas?",
  "¿Hay pagos que no cuadran?",
];
// La API acepta 20 mensajes y el último debe ser la pregunta.
const MAXIMO_TURNOS = 19;

/** Preguntas en lenguaje natural sobre los registros. No los modifica. */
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
        <Encabezado titulo="Consultas" />
        <Aviso tono="atencion">Tu cuenta es de solo lectura. Las consultas necesitan el rol de analista.</Aviso>
      </>
    );
  }

  return (
    <>
      <Encabezado titulo="Consultas" detalle="Pregunta por una orden, un pago, una entrega o una incidencia." />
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
          <div key={indice} className={turno.autor === "persona" ? "ml-8 w-fit max-w-prose justify-self-end rounded-3xl rounded-br-lg bg-tinta px-5 py-3 text-white" : "max-w-prose rounded-3xl rounded-bl-lg bg-superficie px-5 py-3"}>
            <p className="whitespace-pre-line">{turno.texto}</p>
            {turno.consultas && turno.consultas.length > 0 && (
              <p className="mt-2 text-sm text-tinta-suave">Registros consultados: {turno.consultas.join(", ")}</p>
            )}
          </div>
        ))}
        {ocupado && <p className="text-tinta-suave">Consultando los registros…</p>}
        {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
      </div>
      <form onSubmit={enviarFormulario} className="sticky bottom-17 mt-4 flex gap-2 bg-fondo py-3 lg:bottom-0">
        <input aria-label="Tu pregunta" placeholder="Escribe tu pregunta" value={pregunta} maxLength={2000} onChange={(e) => setPregunta(e.target.value)} className={clasesControl} />
        <button type="submit" aria-label="Enviar" disabled={ocupado || !pregunta.trim()} className="grid size-12 shrink-0 place-items-center rounded-full bg-tinta text-white disabled:opacity-40">
          <Icono nombre="enviar" />
        </button>
      </form>
      <div ref={final} />
    </>
  );
}
