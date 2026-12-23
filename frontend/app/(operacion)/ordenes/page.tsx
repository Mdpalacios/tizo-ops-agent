"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { VerMas } from "@/components/interfaz/VerMas";
import { Contenido } from "@/components/interfaz/Contenido";
import { Encabezado, SinResultados, clasesControl } from "@/components/interfaz/Elementos";
import { TarjetaOrden } from "@/components/ordenes/TarjetaOrden";
import { useConsulta } from "@/lib/servicios/consultas";
import { etiquetasEstadoOrden } from "@/lib/utilidades/etiquetas";
import type { Orden } from "@/types/operacion";

/** Búsqueda y filtros de órdenes. Las alertas más urgentes van primero. */
function ListaOrdenes() {
  const alertasEnUrl = useSearchParams().has("alertas");
  const [busqueda, setBusqueda] = useState("");
  const [estadoOrden, setEstadoOrden] = useState("");
  const [pais, setPais] = useState("");
  const [soloAlertas, setSoloAlertas] = useState(alertasEnUrl);
  const [limite, setLimite] = useState(100);
  // La búsqueda espera a que la persona termine de escribir.
  const [busquedaDiferida, setBusquedaDiferida] = useState("");
  useEffect(() => {
    const temporizador = setTimeout(() => setBusquedaDiferida(busqueda), 400);
    return () => clearTimeout(temporizador);
  }, [busqueda]);
  const parametros = new URLSearchParams({
    busqueda: busquedaDiferida,
    estadoOrden,
    pais,
    soloAlertas: String(soloAlertas),
    limite: String(limite),
  });
  const consulta = useConsulta<Orden[]>(`/api/ordenes?${parametros}`, 60);

  return (
    <>
      <Encabezado titulo="Órdenes" detalle="Datos de demostración. Las que necesitan atención aparecen primero." />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <input type="search" aria-label="Buscar por código o comercio" placeholder="Código o comercio" value={busqueda} maxLength={60} onChange={(e) => setBusqueda(e.target.value)} className={`${clasesControl} col-span-2`} />
        <select aria-label="Estado de la orden" value={estadoOrden} onChange={(e) => setEstadoOrden(e.target.value)} className={clasesControl}>
          <option value="">Todo estado</option>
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
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                {ordenes.map((orden) => (
                  <TarjetaOrden key={orden.id} orden={orden} />
                ))}
              </div>
              <VerMas cantidad={ordenes.length} limite={limite} alPedir={setLimite} />
            </div>
          )
        }
      </Contenido>
    </>
  );
}

export default function PaginaOrdenes() {
  return (
    <Suspense>
      <ListaOrdenes />
    </Suspense>
  );
}
