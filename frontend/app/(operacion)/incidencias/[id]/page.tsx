"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { BitacoraAcciones } from "@/components/incidencias/BitacoraAcciones";
import { DecisionRecomendacion } from "@/components/incidencias/DecisionRecomendacion";
import { SeguimientoIncidencia } from "@/components/incidencias/SeguimientoIncidencia";
import { VistaAnalisis } from "@/components/incidencias/VistaAnalisis";
import { Boton } from "@/components/interfaz/Boton";
import { Contenido } from "@/components/interfaz/Contenido";
import { Aviso, Bloque, Encabezado, EtiquetaEstado, EtiquetaPrioridad } from "@/components/interfaz/Elementos";
import { enviar, leerMensajeError } from "@/lib/servicios/api";
import { useActualizarTodo, useConsulta, usePerfil } from "@/lib/servicios/consultas";
import { etiquetar, etiquetasTipo } from "@/lib/utilidades/etiquetas";
import { formatearFecha } from "@/lib/utilidades/formato";
import type { DetalleIncidencia, Evidencia } from "@/types/gestion";

/** Fotografía y dictado originales, con enlaces temporales. */
function Evidencias({ incidencia }: { incidencia: DetalleIncidencia }) {
  if (!incidencia.captura) return null;
  const mostrar = (evidencia: Evidencia) => {
    if (!evidencia.enlaceTemporal) return <p className="text-tinta-suave">El archivo se eliminó al vencer su plazo de retención.</p>;
    if (evidencia.tipoArchivo === "audio") return <audio controls preload="none" src={evidencia.enlaceTemporal} className="w-full" aria-label="Dictado original" />;
    // El enlace firmado vence en minutos, así que no conviene optimizarlo ni guardarlo.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={evidencia.enlaceTemporal} alt="Fotografía de evidencia" className="max-h-96 w-full rounded-xl bg-fondo object-contain" />;
  };
  return (
    <Bloque titulo="Evidencias">
      <div className="space-y-4">
        {incidencia.evidencias.map((evidencia) => (
          <div key={evidencia.tipoArchivo}>{mostrar(evidencia)}</div>
        ))}
        {incidencia.captura.transcripcionVoz && (
          <blockquote className="border-l-3 border-marca pl-3">{incidencia.captura.transcripcionVoz}</blockquote>
        )}
        {incidencia.captura.descripcionOperador && <p>Nota: {incidencia.captura.descripcionOperador}</p>}
      </div>
    </Bloque>
  );
}

/** Pide un análisis para una incidencia que todavía no tiene recomendación. */
function SolicitudAnalisis({ idIncidencia }: { idIncidencia: string }) {
  const actualizarTodo = useActualizarTodo();
  const [ocupado, setOcupado] = useState(false);
  const [mensajeError, setMensajeError] = useState("");

  async function analizar() {
    setOcupado(true);
    setMensajeError("");
    try {
      await enviar("/api/agente/analizar", { idIncidencia });
      await actualizarTodo();
    } catch (error) {
      setMensajeError(leerMensajeError(error));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Bloque titulo="Sin analizar">
      <p className="mb-4">Las reglas detectaron este problema. Pide a la IA que lo explique y recomiende una acción.</p>
      {mensajeError && <div className="mb-3"><Aviso tono="error">{mensajeError}</Aviso></div>}
      <Boton ocupado={ocupado} onClick={analizar}>
        {ocupado ? "Analizando…" : "Analizar con IA"}
      </Boton>
    </Bloque>
  );
}

/** Expediente de una incidencia: recomendación, análisis, evidencias y bitácora. */
export default function PaginaIncidencia() {
  const { id } = useParams<{ id: string }>();
  const { data: perfil } = usePerfil();
  const consulta = useConsulta<DetalleIncidencia>(`/api/incidencias/${encodeURIComponent(id)}`);
  return (
    <Contenido consulta={consulta}>
      {(incidencia) => {
        const abierta = ["pendiente", "en_seguimiento"].includes(incidencia.estadoIncidencia);
        const esAnalista = perfil?.rol === "analista";
        return (
          <>
            <Encabezado titulo={etiquetasTipo[incidencia.tipoIncidencia]} detalle={incidencia.descripcion} />
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <EtiquetaPrioridad nivel={incidencia.nivelPrioridad} />
              <EtiquetaEstado valor={incidencia.estadoIncidencia} />
              {incidencia.codigoOrden && (
                <Link href={`/ordenes/${incidencia.codigoOrden}`} className="py-2 font-semibold text-marca underline-offset-4 hover:underline">
                  Orden {incidencia.codigoOrden}
                </Link>
              )}
              <span className="text-tinta-suave">
                {etiquetar(incidencia.origenDeteccion)}, {formatearFecha(incidencia.creadaEn)}
              </span>
            </div>
            <div className="space-y-4">
              {incidencia.notaResolucion && (
                <Aviso tono="exito">
                  {etiquetar(incidencia.estadoIncidencia)}: {incidencia.notaResolucion}
                </Aviso>
              )}
              {incidencia.recomendaciones.map((recomendacion) => (
                <Bloque key={recomendacion.id} titulo="Acción recomendada">
                  <DecisionRecomendacion recomendacion={recomendacion} />
                </Bloque>
              ))}
              {incidencia.recomendaciones.length === 0 && abierta && esAnalista && <SolicitudAnalisis idIncidencia={incidencia.id} />}
              {incidencia.analisis[0] && (
                <Bloque titulo="Análisis de la IA">
                  <VistaAnalisis analisis={incidencia.analisis[0]} />
                </Bloque>
              )}
              <Evidencias incidencia={incidencia} />
              {abierta && esAnalista && (
                <Bloque titulo="Seguimiento">
                  <SeguimientoIncidencia incidencia={incidencia} />
                </Bloque>
              )}
              <Bloque titulo="Bitácora">
                <BitacoraAcciones acciones={incidencia.acciones} />
              </Bloque>
            </div>
          </>
        );
      }}
    </Contenido>
  );
}
