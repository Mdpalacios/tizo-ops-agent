"use client";

import { useDeferredValue, useState } from "react";
import { Contenido } from "@/components/interfaz/Contenido";
import { Encabezado, SinResultados, clasesControl } from "@/components/interfaz/Elementos";
import { TarjetaOrden } from "@/components/ordenes/TarjetaOrden";
import { useConsulta } from "@/lib/servicios/consultas";
import { etiquetasEstadoOrden } from "@/lib/utilidades/etiquetas";
import type { Orden } from "@/types/operacion";

/** Búsqueda y filtros de órdenes. Las alertas más urgentes van primero. */
export default function PaginaOrdenes() {
  const [busqueda, setBusqueda] = useState("");
  const [estadoOrden, setEstadoOrden] = useState("");
  const [pais, setPais] = useState("");
  const [soloAlertas, setSoloAlertas] = useState(false);
  // La búsqueda espera a que la persona termine de escribir.
  const busquedaDiferida = useDeferredValue(busqueda);
  const parametros = new URLSearchParams({
    busqueda: busquedaDiferida,
    estadoOrden,
    pais,
    soloAlertas: String(soloAlertas),
  });
  const consulta = useConsulta<Orden[]>(`/api/ordenes?${parametros}`, 60);

  return (
    <>
      <Encabezado titulo="Órdenes" detalle="Datos de demostración. Las que necesitan atención aparecen primero." />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <input type="search" aria-label="Buscar por código o comercio" placeholder="Código o comercio" value={busqueda} maxLength={60} onChange={(e) => setBusqueda(e.target.value)} className={`${clasesControl} col-span-2`} />
        <select aria-label="Estado de la orden" value={estadoOrden} onChange={(e) => setEstadoOrden(e.target.value)} className={clasesControl}>
          <option value="">Todos los estados</option>
          {Object.entries(etiquetasEstadoOrden).map(([valor, texto]) => (
            <option key={valor} value={valor}>
              {texto}
            </option>
          ))}
        </select>
        <select aria-label="País" value={pais} onChange={(e) => setPais(e.target.value)} className={clasesControl}>
          <option value="">Ambos países</option>
          <option>Nicaragua</option>
          <option>Guatemala</option>
        </select>
        <label className="col-span-2 flex min-h-11 items-center gap-3 sm:col-span-4">
          <input type="checkbox" checked={soloAlertas} onChange={(e) => setSoloAlertas(e.target.checked)} className="size-5 accent-marca" />
          Mostrar solo órdenes con alertas
        </label>
      </div>
      <Contenido consulta={consulta}>
        {(ordenes) =>
          ordenes.length === 0 ? (
            <SinResultados>Ninguna orden coincide con estos filtros.</SinResultados>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {ordenes.map((orden) => (
                <TarjetaOrden key={orden.id} orden={orden} />
              ))}
            </div>
          )
        }
      </Contenido>
    </>
  );
}
