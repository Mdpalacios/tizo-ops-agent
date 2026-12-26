"use client";

import Link from "next/link";
import { useState } from "react";
import { CapturaFotografia } from "@/components/camara/CapturaFotografia";
import { ConfirmacionIncidencia } from "@/components/incidencias/ConfirmacionIncidencia";
import { RegistroManual } from "@/components/incidencias/RegistroManual";
import { ReportesCampo } from "@/components/incidencias/ReportesCampo";
import { RevisionCaptura } from "@/components/incidencias/RevisionCaptura";
import { Boton, clasesBoton } from "@/components/interfaz/Boton";
import { Aviso, Bloque, Campo, Encabezado, Ficha, Pasos, clasesControl } from "@/components/interfaz/Elementos";
import { leerMensajeError } from "@/lib/servicios/api";
import { enviarCaptura } from "@/lib/servicios/capturas";
import { usePerfil } from "@/lib/servicios/consultas";
import { useBorrador } from "@/lib/utilidades/borrador";
import type { Analisis, Captura } from "@/types/gestion";

const pasos = ["Capturar", "Revisar", "Confirmar"];
// Atajos para empezar a escribir con una sola mano.
const problemasFrecuentes = ["Sin repartidor", "Pago pendiente", "Va con retraso", "Llegó dañado"];

/** Recorrido de captura: capturar, revisar lo leído y confirmar el análisis. */
export default function PaginaCaptura() {
  const { data: perfil } = usePerfil();
  const [fotografia, setFotografia] = useBorrador<Blob | null>("captura.fotografia", null);
  const [codigoOrden, setCodigoOrden] = useBorrador("captura.codigo", "");
  const [descripcionOperador, setDescripcionOperador] = useBorrador("captura.descripcion", "");
  const [captura, setCaptura] = useBorrador<Captura | null>("captura.leida", null);
  const [analisis, setAnalisis] = useBorrador<Analisis | null>("captura.analisis", null);
  const [ocupado, setOcupado] = useState(false);
  const [mensajeError, setMensajeError] = useState("");

  async function procesar() {
    setOcupado(true);
    setMensajeError("");
    try {
      setCaptura(await enviarCaptura({ fotografia, codigoOrden, descripcionOperador }));
      window.scrollTo({ top: 0 });
    } catch (error) {
      setMensajeError(leerMensajeError(error));
    } finally {
      setOcupado(false);
    }
  }

  function reiniciar() {
    setFotografia(null);
    setCodigoOrden("");
    setDescripcionOperador("");
    setCaptura(null);
    setAnalisis(null);
    setMensajeError("");
  }

  if (perfil?.rol === "consulta") {
    return (
      <>
        <Encabezado titulo="Capturar un caso" />
        <Aviso tono="atencion">Tu cuenta es de solo lectura. Pide el rol de analista para registrar capturas.</Aviso>
      </>
    );
  }

  if (captura?.idIncidencia) {
    return (
      <>
        <Encabezado titulo="Ya habías enviado esto" detalle="Esta captura ya tiene una incidencia. No se creó otra." />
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
        <Pasos pasos={pasos} actual={analisis ? 2 : 1} />
        <Encabezado
          titulo={analisis ? "Confirma la incidencia" : "Revisa los datos"}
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
    <div className="mx-auto max-w-2xl">
      <Pasos pasos={pasos} actual={0} />
      <Encabezado titulo="Capturar un caso" detalle="Con una foto, un texto o ambos." />
      <div className="space-y-4">
        <CapturaFotografia fotografia={fotografia} alCambiar={setFotografia} />
        <Bloque>
          <div className="space-y-4">
            <Campo etiqueta="¿Qué sucede?">
              <textarea rows={3} maxLength={2000} value={descripcionOperador} onChange={(e) => setDescripcionOperador(e.target.value)} placeholder="La orden TZ-1024 está lista y nadie la ha recogido." className={clasesControl} />
            </Campo>
            {!descripcionOperador && (
              <div role="group" aria-label="Problemas frecuentes" className="flex flex-wrap gap-2">
                {problemasFrecuentes.map((problema) => (
                  <Ficha key={problema} activa={false} alPulsar={() => setDescripcionOperador(`${problema}. `)}>
                    {problema}
                  </Ficha>
                ))}
              </div>
            )}
            <Campo etiqueta="Código de orden (opcional)" ayuda="Si aparece en la foto o en el texto, se detecta solo.">
              <input value={codigoOrden} onChange={(e) => setCodigoOrden(e.target.value)} maxLength={20} placeholder="TZ-1024" autoCapitalize="characters" autoComplete="off" className={clasesControl} />
            </Campo>
          </div>
        </Bloque>
        {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
        <Boton ocupado={ocupado} disabled={!fotografia && !descripcionOperador.trim()} onClick={procesar} className="w-full">
          {ocupado ? "Leyendo la captura…" : "Continuar"}
        </Boton>
        <RegistroManual codigoInicial={codigoOrden} descripcionInicial={descripcionOperador} />
        <ReportesCampo alRevisar={setCaptura} />
      </div>
    </div>
  );
}
