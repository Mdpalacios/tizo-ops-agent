"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Contenido } from "@/components/interfaz/Contenido";
import { VerMas } from "@/components/interfaz/VerMas";
import { Encabezado, Ficha, Fichas, SinResultados, clasesControl } from "@/components/interfaz/Elementos";
import { TarjetaOrden } from "@/components/ordenes/TarjetaOrden";
import { useConsulta } from "@/lib/servicios/consultas";
import { etiquetasEstadoOrden } from "@/lib/utilidades/etiquetas";
import type { Orden } from "@/types/operacion";

const opcionesEstado = { "": "Todas", ...etiquetasEstadoOrden };

/** Búsqueda y filtros de órdenes. Las alertas más urgentes van primero. */
function ListaOrdenes() {
  const [busqueda, setBusqueda] = useState("");
  const [estadoOrden, setEstadoOrden] = useState("");
  const [soloAlertas, setSoloAlertas] = useState(useSearchParams().has("alertas"));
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
    soloAlertas: String(soloAlertas),
    limite: String(limite),
  });
  const consulta = useConsulta<Orden[]>(`/api/ordenes?${parametros}`, 60);
  const hayFiltros = Boolean(busqueda || estadoOrden || soloAlertas);

  return (
    <>
      <Encabezado titulo="Órdenes" detalle="Las que necesitan atención aparecen primero." />
      <div className="mb-5 space-y-2">
        <input type="search" aria-label="Buscar por código o comercio" placeholder="Buscar por código o comercio" value={busqueda} maxLength={60} onChange={(e) => setBusqueda(e.target.value)} className={clasesControl} />
        <Fichas nombre="Estado de la orden" opciones={opcionesEstado} valor={estadoOrden} alCambiar={setEstadoOrden} />
        <Ficha activa={soloAlertas} alPulsar={() => setSoloAlertas(!soloAlertas)}>
          Con alerta
        </Ficha>
      </div>
      <Contenido consulta={consulta}>
        {(ordenes) =>
          ordenes.length === 0 ? (
            <SinResultados icono="ordenes" titulo={hayFiltros ? "Ninguna orden coincide" : "Todavía no hay órdenes"}>
              {hayFiltros ? "Prueba con otro código o quita algún filtro." : "Aparecerán aquí cuando se registren en la base de datos."}
            </SinResultados>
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

/** Los filtros pueden venir en la dirección, y eso solo se conoce en el navegador. */
export default function PaginaOrdenes() {
  return (
    <Suspense>
      <ListaOrdenes />
    </Suspense>
  );
}
