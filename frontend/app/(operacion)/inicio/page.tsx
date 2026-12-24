"use client";

import Link from "next/link";
import { useState } from "react";
import { TarjetaIncidencia } from "@/components/incidencias/TarjetaIncidencia";
import { Boton } from "@/components/interfaz/Boton";
import { Contenido } from "@/components/interfaz/Contenido";
import { Aviso, Bloque, Encabezado, SinResultados } from "@/components/interfaz/Elementos";
import { enviar, leerMensajeError } from "@/lib/servicios/api";
import { useActualizarTodo, useConsulta, usePerfil } from "@/lib/servicios/consultas";
import { etiquetasPrioridad, prioridades } from "@/lib/utilidades/etiquetas";
import { formatearFecha } from "@/lib/utilidades/formato";
import type { Indicadores, ReporteOperativo } from "@/types/gestion";
import type { NivelPrioridad } from "@/types/operacion";

const coloresBarra: Record<NivelPrioridad, string> = {
  critica: "bg-critica",
  alta: "bg-alta",
  media: "bg-media",
  baja: "bg-baja",
};

/** Cifras principales; cada una lleva a su sección. */
function Cifras({ indicadores }: { indicadores: Indicadores }) {
  const cifras = [
    { texto: "Órdenes activas", valor: indicadores.ordenesActivas, ruta: "/ordenes" },
    { texto: "Con alerta", valor: indicadores.ordenesConAlerta, ruta: "/ordenes?alertas=1" },
    { texto: "Incidencias abiertas", valor: indicadores.incidenciasAbiertas, ruta: "/incidencias" },
    { texto: "Por decidir", valor: indicadores.recomendacionesPendientes, ruta: "/recomendaciones" },
  ];
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-borde bg-borde lg:grid-cols-4">
      {cifras.map(({ texto, valor, ruta }) => (
        <Link key={texto} href={ruta} className="bg-superficie p-4 hover:bg-marca-clara">
          <span className="block text-3xl font-bold">{valor}</span>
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
                <span className={`block h-full rounded-r ${coloresBarra[nivel]}`} style={{ width: `${(cantidad / maximo) * 100}%` }} />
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
    <Bloque titulo="Resumen operativo">
      {reporte ? (
        <>
          <p className="text-lg font-medium text-pretty">{reporte.titular}</p>
          <p className="mt-2 max-w-prose">{reporte.resumen}</p>
          <ol className="mt-3 list-decimal space-y-1 pl-5">
            {reporte.prioridades.map((prioridad) => (
              <li key={prioridad}>{prioridad}</li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-tinta-suave">Los datos pudieron cambiar desde que se generó: {formatearFecha(reporte.creadoEn)}</p>
        </>
      ) : (
        <p className="text-tinta-suave">El primer resumen aparecerá cuando se ejecute la automatización diaria.</p>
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
    <>
      <Encabezado
        titulo="Operaciones ahora"
        detalle="Datos de demostración."
        accion={
          perfil?.rol === "analista" && (
            <Boton variante="secundario" ocupado={ocupado} onClick={revisarOrdenes}>
              Buscar incidencias
            </Boton>
          )
        }
      />
      <Contenido consulta={consulta}>
        {(indicadores) => (
          <div className="space-y-4">
            {aviso && <Aviso tono={aviso.tono}>{aviso.texto}</Aviso>}
            <Cifras indicadores={indicadores} />
            <div className="grid gap-4 md:grid-cols-2">
              <Bloque titulo="Incidencias abiertas por prioridad">
                <IncidenciasPorPrioridad cantidades={indicadores.incidenciasPorPrioridad} />
              </Bloque>
              <ResumenOperativo reporte={indicadores.ultimoReporte} />
            </div>
            <h2 className="pt-2 text-lg font-semibold">Atender primero</h2>
            {indicadores.incidenciasUrgentes.length === 0 ? (
              <SinResultados>No hay incidencias abiertas.</SinResultados>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {indicadores.incidenciasUrgentes.map((incidencia) => (
                  <TarjetaIncidencia key={incidencia.id} incidencia={incidencia} />
                ))}
              </div>
            )}
          </div>
        )}
      </Contenido>
    </>
  );
}
