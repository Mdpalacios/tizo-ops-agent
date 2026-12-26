"use client";

import Link from "next/link";
import { useState } from "react";
import { TarjetaIncidencia } from "@/components/incidencias/TarjetaIncidencia";
import { Boton } from "@/components/interfaz/Boton";
import { Contenido } from "@/components/interfaz/Contenido";
import { Aviso, Bloque, Encabezado, SinResultados } from "@/components/interfaz/Elementos";
import { Icono } from "@/components/interfaz/Icono";
import { Manchas } from "@/components/interfaz/Manchas";
import { enviar, leerMensajeError } from "@/lib/servicios/api";
import { useActualizarTodo, useConsulta, usePerfil } from "@/lib/servicios/consultas";
import { etiquetasPrioridad, prioridades } from "@/lib/utilidades/etiquetas";
import { formatearFecha } from "@/lib/utilidades/formato";
import type { Indicadores, ReporteOperativo } from "@/types/gestion";
import type { NivelPrioridad } from "@/types/operacion";

const MAXIMO_URGENTES = 4;

const coloresBarra: Record<NivelPrioridad, string> = {
  critica: "bg-critica",
  alta: "bg-alta",
  media: "bg-marca",
  baja: "bg-tinta-suave",
};

/** Acción principal del analista, siempre a la vista. */
function AccesoCaptura() {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-tinta text-white">
      <Manchas className="absolute inset-y-0 right-0 h-full w-3/5" />
      <div className="relative w-1/2 p-5 sm:p-7">
        <h2 className="text-xl font-bold text-balance sm:text-2xl">¿Algo no va bien con una orden?</h2>
        <p className="mt-1 hidden text-white/80 sm:block">Toma una foto o cuéntalo.</p>
        <Link href="/captura" className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-5 font-semibold text-tinta hover:bg-turquesa focus-visible:outline-white">
          <Icono nombre="camara" />
          Capturar
        </Link>
      </div>
    </section>
  );
}

/** Cifras principales; cada una lleva a su sección. */
function Cifras({ indicadores }: { indicadores: Indicadores }) {
  const cifras = [
    { texto: "Incidencias abiertas", valor: indicadores.incidenciasAbiertas, ruta: "/incidencias" },
    { texto: "Por decidir", valor: indicadores.recomendacionesPendientes, ruta: "/recomendaciones" },
    { texto: "Órdenes con alerta", valor: indicadores.ordenesConAlerta, ruta: "/ordenes?alertas=1" },
    { texto: "Órdenes activas", valor: indicadores.ordenesActivas, ruta: "/ordenes" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cifras.map(({ texto, valor, ruta }) => (
        <Link key={texto} href={ruta} className="rounded-3xl bg-superficie p-4 ring-tinta hover:ring-1">
          <span className="block text-3xl font-bold tabular-nums">{valor}</span>
          <span className="text-tinta-suave">{texto}</span>
        </Link>
      ))}
    </div>
  );
}

/** Barras horizontales con el número escrito al lado. */
function IncidenciasPorPrioridad({ cantidades }: { cantidades: Indicadores["incidenciasPorPrioridad"] }) {
  const maximo = Math.max(1, ...Object.values(cantidades));
  return (
    <dl className="space-y-3">
      {prioridades.map((nivel) => {
        const cantidad = cantidades[nivel] ?? 0;
        return (
          <div key={nivel} className="grid grid-cols-[4rem_1fr_2rem] items-center gap-3">
            <dt>{etiquetasPrioridad[nivel]}</dt>
            <dd className="contents">
              <span aria-hidden className="block h-3">
                <span className={`block h-full rounded-full ${coloresBarra[nivel]}`} style={{ width: `${(cantidad / maximo) * 100}%` }} />
              </span>
              <span className="text-right font-semibold tabular-nums">{cantidad}</span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Último resumen que generó el flujo programado de n8n. */
function ResumenOperativo({ reporte }: { reporte: ReporteOperativo | null }) {
  return (
    <Bloque titulo="Resumen del turno">
      {reporte ? (
        <>
          <p className="text-lg font-medium text-pretty">{reporte.titular}</p>
          <p className="mt-2 max-w-prose">{reporte.resumen}</p>
          <ol className="mt-3 list-decimal space-y-1 pl-5">
            {reporte.prioridades.map((prioridad) => (
              <li key={prioridad}>{prioridad}</li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-tinta-suave">Generado: {formatearFecha(reporte.creadoEn)}</p>
        </>
      ) : (
        <p className="text-tinta-suave">El resumen se genera solo, una vez al día.</p>
      )}
    </Bloque>
  );
}

/** Panel de operaciones. */
export default function PaginaInicio() {
  const consulta = useConsulta<Indicadores>("/api/indicadores", 60);
  const { data: perfil } = usePerfil();
  const actualizarTodo = useActualizarTodo();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ tono: "exito" | "error"; texto: string } | null>(null);

  async function revisarOrdenes() {
    setOcupado(true);
    setAviso(null);
    try {
      const resultado = await enviar<{ ordenesRevisadas: number; incidenciasCreadas: number }>("/api/incidencias/detectar");
      const { ordenesRevisadas, incidenciasCreadas } = resultado;
      setAviso({ tono: "exito", texto: `Órdenes revisadas: ${ordenesRevisadas}. Incidencias nuevas: ${incidenciasCreadas}.` });
      await actualizarTodo();
    } catch (error) {
      setAviso({ tono: "error", texto: leerMensajeError(error) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Contenido consulta={consulta}>
      {(indicadores) => (
        <>
          <Encabezado titulo={`Hola, ${perfil?.nombreCompleto.split(" ")[0] ?? ""}`} />
          <div className="space-y-6">
            {perfil?.rol === "analista" && <AccesoCaptura />}
            <section>
              <div className="mb-3 flex min-h-12 items-center justify-between gap-3">
                <h2 className="text-xl font-bold">Atender primero</h2>
                {perfil?.rol === "analista" && indicadores.ordenesActivas > 0 && (
                  <Boton variante="secundario" ocupado={ocupado} onClick={revisarOrdenes}>
                    Revisar órdenes
                  </Boton>
                )}
              </div>
              {aviso && (
                <div className="mb-3">
                  <Aviso tono={aviso.tono}>{aviso.texto}</Aviso>
                </div>
              )}
              {indicadores.incidenciasUrgentes.length === 0 ? (
                <SinResultados icono="listo" titulo="No hay nada urgente">
                  Las incidencias abiertas aparecerán aquí, de la más a la menos urgente.
                </SinResultados>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {indicadores.incidenciasUrgentes.slice(0, MAXIMO_URGENTES).map((incidencia) => (
                    <TarjetaIncidencia key={incidencia.id} incidencia={incidencia} />
                  ))}
                </div>
              )}
              {indicadores.incidenciasAbiertas > MAXIMO_URGENTES && (
                <Link href="/incidencias" className="mt-3 inline-flex min-h-11 items-center gap-1 font-semibold text-marca underline-offset-4 hover:underline">
                  Ver las {indicadores.incidenciasAbiertas} incidencias
                  <Icono nombre="siguiente" className="size-5" />
                </Link>
              )}
            </section>
            <Cifras indicadores={indicadores} />
            <div className="grid gap-4 md:grid-cols-2">
              <ResumenOperativo reporte={indicadores.ultimoReporte} />
              {indicadores.incidenciasAbiertas > 0 && (
                <Bloque titulo="Incidencias por prioridad">
                  <IncidenciasPorPrioridad cantidades={indicadores.incidenciasPorPrioridad} />
                </Bloque>
              )}
            </div>
          </div>
        </>
      )}
    </Contenido>
  );
}
