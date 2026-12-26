"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useConsulta } from "@/lib/servicios/consultas";
import { obtenerSupabase } from "@/lib/supabase/cliente";
import { useCerrarConEscape } from "@/lib/utilidades/escape";
import type { Indicadores, Perfil } from "@/types/gestion";
import { Icono, type NombreIcono } from "./Icono";
import { Manchas } from "./Manchas";

interface Seccion {
  ruta: string;
  texto: string;
  icono: NombreIcono;
}

// En el celular, la captura queda al centro y al alcance del pulgar.
const enBarra: Seccion[] = [
  { ruta: "/inicio", texto: "Inicio", icono: "inicio" },
  { ruta: "/incidencias", texto: "Incidencias", icono: "incidencias" },
  { ruta: "/captura", texto: "Capturar", icono: "camara" },
  { ruta: "/ordenes", texto: "Órdenes", icono: "ordenes" },
];
const enMenu: Seccion[] = [
  { ruta: "/recomendaciones", texto: "Por decidir", icono: "decisiones" },
  { ruta: "/asistente", texto: "Consultas", icono: "consultas" },
  { ruta: "/historial", texto: "Historial", icono: "historial" },
];

/** Cantidad pendiente junto a una sección. */
function Contador({ cantidad, className = "" }: { cantidad: number; className?: string }) {
  if (!cantidad) return null;
  return (
    <span className={`grid h-5 min-w-5 place-items-center rounded-full bg-critica px-1.5 text-xs font-semibold text-white ${className}`}>
      {cantidad}
    </span>
  );
}

/** Menú lateral en escritorio y barra inferior en el celular. */
export function Navegacion({ perfil }: { perfil: Perfil }) {
  const rutaActual = usePathname();
  const { data: indicadores } = useConsulta<Indicadores>("/api/indicadores", 60);
  const [menuAbierto, setMenuAbierto] = useState(false);
  useCerrarConEscape(menuAbierto, () => setMenuAbierto(false));
  const estaActiva = (ruta: string) => rutaActual === ruta || rutaActual.startsWith(`${ruta}/`);
  const cerrarSesion = () => obtenerSupabase().auth.signOut();
  const pendientes: Record<string, number> = {
    "/incidencias": indicadores?.incidenciasAbiertas ?? 0,
    "/recomendaciones": indicadores?.recomendacionesPendientes ?? 0,
  };

  return (
    <>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col overflow-hidden bg-tinta p-4 text-white lg:flex">
        <p className="px-3 pt-2 pb-6 text-2xl font-bold tracking-tight">Tizo Ops</p>
        <Link href="/captura" className="mb-4 flex min-h-12 items-center justify-center gap-2 rounded-full bg-turquesa font-semibold text-tinta hover:bg-white focus-visible:outline-white">
          <Icono nombre="camara" />
          Capturar
        </Link>
        <nav aria-label="Secciones" className="flex flex-1 flex-col gap-1">
          {[...enBarra, ...enMenu]
            .filter(({ ruta }) => ruta !== "/captura")
            .map(({ ruta, texto, icono }) => (
              <Link
                key={ruta}
                href={ruta}
                aria-current={estaActiva(ruta) ? "page" : undefined}
                className="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-white/80 hover:bg-white/10 focus-visible:outline-white aria-[current=page]:bg-white aria-[current=page]:font-semibold aria-[current=page]:text-tinta"
              >
                <Icono nombre={icono} />
                {texto}
                <Contador cantidad={pendientes[ruta]} className="ml-auto" />
              </Link>
            ))}
        </nav>
        <Manchas className="mb-4 h-28 w-full rounded-2xl" />
        <p className="px-3 text-sm text-white/80">{perfil.nombreCompleto}</p>
        <button type="button" onClick={cerrarSesion} className="flex min-h-11 items-center gap-2 rounded-2xl px-3 hover:bg-white/10 focus-visible:outline-white">
          <Icono nombre="salir" className="size-5" />
          Cerrar sesión
        </button>
      </aside>

      {menuAbierto && (
        <div className="fixed inset-0 z-20 lg:hidden">
          <button type="button" aria-label="Cerrar menú" className="absolute inset-0 bg-tinta/50" onClick={() => setMenuAbierto(false)} />
          <nav aria-label="Más secciones" className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-superficie p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
            {enMenu.map(({ ruta, texto, icono }) => (
              <Link key={ruta} href={ruta} onClick={() => setMenuAbierto(false)} className="flex min-h-14 items-center gap-3 rounded-2xl px-3 text-lg active:bg-fondo">
                <Icono nombre={icono} />
                {texto}
                <Contador cantidad={pendientes[ruta]} className="ml-auto" />
              </Link>
            ))}
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-borde px-3 pt-2">
              <p className="text-tinta-suave">{perfil.nombreCompleto}</p>
              <button type="button" onClick={cerrarSesion} className="min-h-12 font-semibold text-critica">
                Cerrar sesión
              </button>
            </div>
          </nav>
        </div>
      )}

      <nav aria-label="Navegación principal" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-borde bg-superficie pb-[env(safe-area-inset-bottom)] lg:hidden">
        {enBarra.map(({ ruta, texto, icono }) => (
          <Link
            key={ruta}
            href={ruta}
            onClick={() => setMenuAbierto(false)}
            aria-current={estaActiva(ruta) ? "page" : undefined}
            className="flex min-h-17 flex-col items-center justify-end gap-1 pb-2 text-xs text-tinta-suave aria-[current=page]:font-semibold aria-[current=page]:text-tinta"
          >
            {ruta === "/captura" ? (
              <span className="-mt-6 grid size-14 place-items-center rounded-full bg-tinta text-turquesa ring-4 ring-superficie">
                <Icono nombre={icono} className="size-7" />
              </span>
            ) : (
              <span className="relative">
                <Icono nombre={icono} />
                <Contador cantidad={pendientes[ruta]} className="absolute -top-2 left-3.5" />
              </span>
            )}
            {texto}
          </Link>
        ))}
        <button
          type="button"
          aria-expanded={menuAbierto}
          onClick={() => setMenuAbierto(!menuAbierto)}
          className={`flex min-h-17 flex-col items-center justify-end gap-1 pb-2 text-xs ${enMenu.some((s) => estaActiva(s.ruta)) ? "font-semibold" : "text-tinta-suave"}`}
        >
          <span className="relative">
            <Icono nombre="mas" />
            <Contador cantidad={pendientes["/recomendaciones"]} className="absolute -top-2 left-3.5" />
          </span>
          Más
        </button>
      </nav>
    </>
  );
}
