"use client";

import Link from "next/link";
import { useState } from "react";
import { CapturaFotografia } from "@/components/camara/CapturaFotografia";
import { ConfirmacionIncidencia } from "@/components/incidencias/ConfirmacionIncidencia";
import { RevisionCaptura } from "@/components/incidencias/RevisionCaptura";
import { Boton, clasesBoton } from "@/components/interfaz/Boton";
import { Aviso, Bloque, Campo, Encabezado, clasesControl } from "@/components/interfaz/Elementos";
import { GrabadoraVoz } from "@/components/voz/GrabadoraVoz";
import { leerMensajeError } from "@/lib/servicios/api";
import { enviarCaptura } from "@/lib/servicios/capturas";
import { usePerfil } from "@/lib/servicios/consultas";
import type { Analisis, Captura } from "@/types/gestion";

/** Recorrido de captura: capturar, revisar lo leído y confirmar el análisis. */
export default function PaginaCaptura() {
  const { data: perfil } = usePerfil();
  const [fotografia, setFotografia] = useState<Blob | null>(null);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [codigoOrden, setCodigoOrden] = useState("");
  const [descripcionOperador, setDescripcionOperador] = useState("");
  const [grabando, setGrabando] = useState(false);
  const [captura, setCaptura] = useState<Captura | null>(null);
  const [analisis, setAnalisis] = useState<Analisis | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [mensajeError, setMensajeError] = useState("");

  async function procesar() {
    setOcupado(true);
    setMensajeError("");
    try {
      setCaptura(await enviarCaptura({ fotografia, audio, codigoOrden, descripcionOperador }));
      window.scrollTo({ top: 0 });
    } catch (error) {
      setMensajeError(leerMensajeError(error));
    } finally {
      setOcupado(false);
    }
  }

  function reiniciar() {
    setFotografia(null);
    setAudio(null);
    setCodigoOrden("");
    setDescripcionOperador("");
    setCaptura(null);
    setAnalisis(null);
    setMensajeError("");
  }

  if (perfil?.rol === "consulta") {
    return (
      <>
        <Encabezado titulo="Captura inteligente" />
        <Aviso tono="atencion">Tu cuenta es de solo lectura. Pide el rol de analista para registrar capturas.</Aviso>
      </>
    );
  }

  if (captura?.idIncidencia) {
    return (
      <>
        <Encabezado titulo="Ya habías enviado esto" detalle="Esta fotografía o dictado ya tiene una incidencia. No se creó otra." />
        <div className="flex flex-wrap gap-3">
          <Link href={`/incidencias/${captura.idIncidencia}`} className={clasesBoton()}>
            Ver la incidencia
          </Link>
          <Boton variante="secundario" onClick={reiniciar}>
            Nueva captura
          </Boton>
        </div>
      </>
    );
  }

  if (captura) {
    return (
      <>
        <Encabezado
          titulo={analisis ? "Revisa el análisis" : "Revisa lo que leyó la IA"}
          detalle={analisis ? "Todavía no se ha registrado nada." : "Corrige lo que haga falta antes de analizar."}
          accion={
            <Boton variante="texto" onClick={reiniciar}>
              Empezar de nuevo
            </Boton>
          }
        />
        {analisis ? (
          <ConfirmacionIncidencia analisis={analisis} />
        ) : (
          <RevisionCaptura captura={captura} alAnalizar={setAnalisis} />
        )}
      </>
    );
  }

  return (
    <>
      <Encabezado titulo="Captura inteligente" detalle="Toma una fotografía, dicta lo que sucede o usa ambas." />
      <div className="space-y-4">
        <Bloque titulo="Fotografía">
          <CapturaFotografia fotografia={fotografia} alCambiar={setFotografia} />
        </Bloque>
        <Bloque titulo="Voz">
          <GrabadoraVoz audio={audio} alCambiar={setAudio} alGrabar={setGrabando} />
        </Bloque>
        <Bloque titulo="Datos opcionales">
          <div className="space-y-4">
            <Campo etiqueta="Código de orden" ayuda="Si lo dictas o se ve en la fotografía, se detecta solo.">
              <input value={codigoOrden} onChange={(e) => setCodigoOrden(e.target.value)} maxLength={20} placeholder="TZ-1024" autoCapitalize="characters" autoComplete="off" className={clasesControl} />
            </Campo>
            <Campo etiqueta="Nota">
              <textarea rows={2} maxLength={2000} value={descripcionOperador} onChange={(e) => setDescripcionOperador(e.target.value)} className={clasesControl} />
            </Campo>
          </div>
        </Bloque>
        {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
        <Boton ocupado={ocupado} disabled={(!fotografia && !audio) || grabando} onClick={procesar} className="w-full">
          {ocupado ? "Leyendo la captura…" : "Continuar"}
        </Boton>
      </div>
    </>
  );
}
