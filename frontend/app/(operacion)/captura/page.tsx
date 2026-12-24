"use client";

import Link from "next/link";
import { useState } from "react";
import { CapturaFotografia } from "@/components/camara/CapturaFotografia";
import { ConfirmacionIncidencia } from "@/components/incidencias/ConfirmacionIncidencia";
import { RegistroManual } from "@/components/incidencias/RegistroManual";
import { RevisionCaptura } from "@/components/incidencias/RevisionCaptura";
import { Boton, clasesBoton } from "@/components/interfaz/Boton";
import { Aviso, Bloque, Campo, Encabezado, clasesControl } from "@/components/interfaz/Elementos";
import { leerMensajeError } from "@/lib/servicios/api";
import { enviarCaptura } from "@/lib/servicios/capturas";
import { usePerfil } from "@/lib/servicios/consultas";
import { useBorrador } from "@/lib/utilidades/borrador";
import type { Analisis, Captura } from "@/types/gestion";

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
        <Encabezado titulo="Captura inteligente" />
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
      <Encabezado titulo="Captura inteligente" detalle="Toma una fotografía, describe lo que sucede o usa ambas." />
      <div className="space-y-4">
        <Bloque titulo="Fotografía">
          <CapturaFotografia fotografia={fotografia} alCambiar={setFotografia} />
        </Bloque>
        <Bloque titulo="Caso">
          <div className="space-y-4">
            <Campo etiqueta="Qué sucede">
              <textarea rows={4} maxLength={2000} value={descripcionOperador} onChange={(e) => setDescripcionOperador(e.target.value)} placeholder="La orden TZ-1024 está lista y nadie la ha recogido." className={clasesControl} />
            </Campo>
            <Campo etiqueta="Código de orden (opcional)" ayuda="Si lo escribes arriba o se ve en la fotografía, se detecta solo.">
              <input value={codigoOrden} onChange={(e) => setCodigoOrden(e.target.value)} maxLength={20} placeholder="TZ-1024" autoCapitalize="characters" autoComplete="off" className={clasesControl} />
            </Campo>
          </div>
        </Bloque>
        {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
        <Boton ocupado={ocupado} disabled={!fotografia && !descripcionOperador.trim()} onClick={procesar} className="w-full">
          {ocupado ? "Leyendo la captura…" : "Continuar"}
        </Boton>
        <RegistroManual codigoInicial={codigoOrden} descripcionInicial={descripcionOperador} />
      </div>
    </>
  );
}
