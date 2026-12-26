"use client";

import { useState, type FormEvent } from "react";
import { BitacoraAcciones } from "@/components/incidencias/BitacoraAcciones";
import { Boton } from "@/components/interfaz/Boton";
import { Contenido } from "@/components/interfaz/Contenido";
import { Bloque, Encabezado, SinResultados, clasesControl } from "@/components/interfaz/Elementos";
import { useConsulta } from "@/lib/servicios/consultas";
import type { RegistroAccion } from "@/types/gestion";

const POR_PAGINA = 30;

/** Bitácora completa: análisis, decisiones y automatizaciones. */
export default function PaginaHistorial() {
  const [filtro, setFiltro] = useState({ codigoOrden: "", pagina: 0 });
  const parametros = new URLSearchParams({
    codigoOrden: filtro.codigoOrden,
    desplazamiento: String(filtro.pagina * POR_PAGINA),
    limite: String(POR_PAGINA),
  });
  const consulta = useConsulta<RegistroAccion[]>(`/api/historial?${parametros}`);

  function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setFiltro({ codigoOrden: String(new FormData(evento.currentTarget).get("codigo")).trim(), pagina: 0 });
  }

  return (
    <>
      <Encabezado titulo="Historial" detalle="Qué se analizó, qué se decidió y quién lo hizo." />
      <form onSubmit={buscar} className="mb-4 flex gap-3 sm:max-w-md">
        <input name="codigo" type="search" aria-label="Código de orden" placeholder="Código de orden" maxLength={20} className={clasesControl} />
        <Boton type="submit" variante="secundario">
          Buscar
        </Boton>
      </form>
      {/* Un código mal escrito es un error que se corrige en el formulario. */}
      <Contenido consulta={consulta.error ? { ...consulta, data: undefined } : consulta}>
        {(acciones) => (
          <div className="space-y-4">
            {acciones.length === 0 ? (
              <SinResultados icono="historial" titulo="No hay acciones registradas">Cada análisis, decisión y cambio quedará anotado aquí.</SinResultados>
            ) : (
              <Bloque>
                <BitacoraAcciones acciones={acciones} conEnlaces />
              </Bloque>
            )}
            <div className="flex justify-between gap-3" hidden={filtro.pagina === 0 && acciones.length < POR_PAGINA}>
              <Boton variante="secundario" disabled={filtro.pagina === 0} onClick={() => setFiltro({ ...filtro, pagina: filtro.pagina - 1 })}>
                Más recientes
              </Boton>
              <Boton variante="secundario" disabled={acciones.length < POR_PAGINA} onClick={() => setFiltro({ ...filtro, pagina: filtro.pagina + 1 })}>
                Más antiguas
              </Boton>
            </div>
          </div>
        )}
      </Contenido>
    </>
  );
}
