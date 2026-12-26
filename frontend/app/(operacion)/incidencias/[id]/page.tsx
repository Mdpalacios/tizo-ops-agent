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

/** Fotografía, con enlace temporal, y descripción original. */
function Evidencias({ incidencia }: { incidencia: DetalleIncidencia }) {
  if (!incidencia.captura) return null;
  const mostrar = (evidencia: Evidencia) => {
    if (!evidencia.enlaceTemporal) return <p className="text-tinta-suave">El archivo se eliminó al vencer su plazo de retención.</p>;
    // El enlace firmado vence en minutos, así que no conviene optimizarlo ni guardarlo.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={evidencia.enlaceTemporal} alt="Fotografía de evidencia" className="max-h-96 w-full rounded-2xl bg-fondo object-contain" />;
  };
  return (
    <Bloque titulo="Evidencias">
      <div className="space-y-4">
        {incidencia.evidencias.map((evidencia) => (
          <div key={evidencia.creadoEn}>{mostrar(evidencia)}</div>
        ))}
        {incidencia.captura.descripcionOperador && (
          <blockquote className="rounded-2xl bg-fondo px-4 py-3">{incidencia.captura.descripcionOperador}</blockquote>
        )}
      </div>
    </Bloque>
  );
}

/** Pide un análisis para una incidencia que todavía no tiene recomendación. */
function SolicitudAnalisis({ idIncidencia, rechazada }: { idIncidencia: string; rechazada: boolean }) {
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
    <Bloque titulo={rechazada ? "Pedir otra recomendación" : "Siguiente paso"}>
      <p className="mb-4">Compara los registros de la orden para entender qué pasó y qué conviene hacer.</p>
      {mensajeError && <div className="mb-3"><Aviso tono="error">{mensajeError}</Aviso></div>}
      <Boton ocupado={ocupado} onClick={analizar}>
        {ocupado ? "Analizando…" : "Analizar incidencia"}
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
            <Encabezado
              volver={{ ruta: "/incidencias", texto: "Incidencias" }}
              titulo={etiquetasTipo[incidencia.tipoIncidencia]}
              detalle={incidencia.descripcion}
            />
            <div className="mb-5 flex flex-wrap items-center gap-2">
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
            <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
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
                {abierta && esAnalista && incidencia.recomendaciones.every((r) => r.estadoRecomendacion === "rechazada") && (
                  <SolicitudAnalisis idIncidencia={incidencia.id} rechazada={incidencia.recomendaciones.length > 0} />
                )}
                {incidencia.analisis[0] && (
                  <Bloque titulo="Análisis">
                    <VistaAnalisis analisis={incidencia.analisis[0]} />
                  </Bloque>
                )}
              </div>
              <div className="space-y-4">
                {abierta && esAnalista && (
                  <Bloque titulo="Cerrar o ajustar">
                    <SeguimientoIncidencia incidencia={incidencia} />
                  </Bloque>
                )}
                <Evidencias incidencia={incidencia} />
                <Bloque titulo="Historial">
                  <BitacoraAcciones acciones={incidencia.acciones} />
                </Bloque>
              </div>
            </div>
          </>
        );
      }}
    </Contenido>
  );
}
