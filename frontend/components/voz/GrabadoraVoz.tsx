"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Boton } from "@/components/interfaz/Boton";
import { Aviso } from "@/components/interfaz/Elementos";

interface Propiedades {
  audio: Blob | null;
  alCambiar: (audio: Blob | null) => void;
  /** Informa si se está grabando, para no enviar un dictado a medias. */
  alGrabar: (grabando: boolean) => void;
}

const SEGUNDOS_MAXIMOS = 120;
// Chrome y Firefox graban WebM; Safari graba MP4.
const FORMATOS = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];

/** Explica por qué no se pudo usar el micrófono. */
function explicarFallo(error: unknown): string {
  const nombre = error instanceof DOMException ? error.name : "";
  if (nombre === "NotAllowedError") return "No hay permiso para usar el micrófono. Actívalo en los ajustes del navegador.";
  if (nombre === "NotFoundError") return "No se encontró un micrófono en este dispositivo.";
  return "No se pudo iniciar la grabación. Intenta de nuevo.";
}

/** «1:05» */
function formatearTiempo(segundos: number): string {
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;
}

/** Graba un dictado, lo reproduce y permite repetirlo. */
export function GrabadoraVoz({ audio, alCambiar, alGrabar }: Propiedades) {
  const grabadora = useRef<MediaRecorder | null>(null);
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [mensajeError, setMensajeError] = useState("");
  const reproduccion = useMemo(() => (audio ? URL.createObjectURL(audio) : null), [audio]);

  useEffect(() => () => {
    if (reproduccion) URL.revokeObjectURL(reproduccion);
  }, [reproduccion]);

  useEffect(() => {
    if (!grabando) return;
    const inicio = Date.now();
    const reloj = setInterval(() => {
      const transcurridos = Math.floor((Date.now() - inicio) / 1000);
      setSegundos(transcurridos);
      if (transcurridos >= SEGUNDOS_MAXIMOS) grabadora.current?.stop();
    }, 250);
    return () => clearInterval(reloj);
  }, [grabando]);

  // Al salir de la pantalla se apaga el micrófono.
  useEffect(() => () => grabadora.current?.stream.getTracks().forEach((pista) => pista.stop()), []);

  async function iniciarGrabacion() {
    setMensajeError("");
    try {
      if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") {
        setMensajeError("Este navegador no permite grabar. Escribe la descripción.");
        return;
      }
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const formato = FORMATOS.find((tipo) => MediaRecorder.isTypeSupported(tipo));
      const nueva = new MediaRecorder(flujo, { mimeType: formato, audioBitsPerSecond: 48_000 });
      const partes: Blob[] = [];
      nueva.ondataavailable = (evento) => partes.push(evento.data);
      nueva.onstop = () => {
        flujo.getTracks().forEach((pista) => pista.stop());
        setGrabando(false);
        alGrabar(false);
        alCambiar(new Blob(partes, { type: nueva.mimeType }));
      };
      nueva.start();
      grabadora.current = nueva;
      setSegundos(0);
      setGrabando(true);
      alGrabar(true);
    } catch (error) {
      setMensajeError(explicarFallo(error));
    }
  }

  if (reproduccion) {
    return (
      <div className="space-y-3">
        <audio controls src={reproduccion} className="w-full" aria-label="Dictado grabado" />
        <Boton variante="secundario" onClick={() => alCambiar(null)} className="w-full">
          Borrar y grabar otra vez
        </Boton>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {grabando ? (
        <Boton variante="peligro" onClick={() => grabadora.current?.stop()} className="w-full">
          <span aria-hidden className="size-3 animate-pulse rounded-full bg-critica" />
          <span className="tabular-nums">Detener · {formatearTiempo(segundos)}</span>
        </Boton>
      ) : (
        <Boton onClick={iniciarGrabacion} className="w-full">
          Grabar dictado
        </Boton>
      )}
      <p className="text-sm text-tinta-suave" aria-live="polite">
        {grabando ? "Grabando. Di el código de la orden y qué sucede." : "Ejemplo: «La orden TZ-1024 está lista, pero el repartidor no ha llegado»."}
      </p>
      {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
    </div>
  );
}
