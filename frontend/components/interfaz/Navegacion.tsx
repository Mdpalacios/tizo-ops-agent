"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { obtenerSupabase } from "@/lib/supabase/cliente";
import { useCerrarConEscape } from "@/lib/utilidades/escape";
import type { Perfil } from "@/types/gestion";

// Trazos de los iconos en una cuadrícula de 24 x 24.
const iconos = {
  inicio: "M3 11 12 4l9 7M6 9.5V20h12V9.5",
  ordenes: "M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2",
  captura: "M4 8h3l2-3h6l2 3h3v11H4V8Zm8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  incidencias: "M12 4 3 20h18L12 4Zm0 6v4m0 3v.01",
  recomendaciones: "m5 12 4 4L19 6",
  asistente: "M4 5h16v11H9l-5 4V5Z",
  historial: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  mas: "M5 12h.01M12 12h.01M19 12h.01",
};

const secciones = [
  { ruta: "/inicio", texto: "Inicio", icono: iconos.inicio, enBarra: true },
  { ruta: "/ordenes", texto: "Órdenes", icono: iconos.ordenes, enBarra: true },
  { ruta: "/captura", texto: "Captura", icono: iconos.captura, enBarra: true },
  { ruta: "/incidencias", texto: "Incidencias", icono: iconos.incidencias, enBarra: true },
  { ruta: "/recomendaciones", texto: "Recomendaciones", icono: iconos.recomendaciones, enBarra: false },
  { ruta: "/asistente", texto: "Asistente", icono: iconos.asistente, enBarra: false },
  { ruta: "/historial", texto: "Historial", icono: iconos.historial, enBarra: false },
];

function Icono({ trazo }: { trazo: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={trazo} />
    </svg>
  );
}

/** Menú lateral en escritorio y barra inferior en el celular. */
export function Navegacion({ perfil }: { perfil: Perfil }) {
  const rutaActual = usePathname();
  const [menuAbierto, setMenuAbierto] = useState(false);
  useCerrarConEscape(menuAbierto, () => setMenuAbierto(false));
  const estaActiva = (ruta: string) => rutaActual === ruta || rutaActual.startsWith(`${ruta}/`);
  const cerrarSesion = () => obtenerSupabase().auth.signOut();
  const enMenu = secciones.filter((seccion) => !seccion.enBarra);

  return (
    <>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-marca-oscura p-4 text-white lg:flex">
        <p className="px-3 pt-2 pb-6 text-xl font-bold tracking-tight">Tizo Ops Agent</p>
        <nav aria-label="Secciones" className="flex flex-1 flex-col gap-1">
          {secciones.map(({ ruta, texto, icono }) => (
            <Link
              key={ruta}
              href={ruta}
              aria-current={estaActiva(ruta) ? "page" : undefined}
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-white/85 hover:bg-white/10 focus-visible:outline-white aria-[current=page]:bg-white aria-[current=page]:font-semibold aria-[current=page]:text-marca-oscura"
            >
              <Icono trazo={icono} />
              {texto}
            </Link>
          ))}
        </nav>
        <p className="px-3 text-sm text-white/80">{perfil.nombreCompleto}</p>
        <button type="button" onClick={cerrarSesion} className="mt-1 min-h-11 rounded-xl px-3 text-left hover:bg-white/10 focus-visible:outline-white">
          Cerrar sesión
        </button>
      </aside>

      {menuAbierto && (
        <div className="fixed inset-0 z-20 lg:hidden">
          <button type="button" aria-label="Cerrar menú" className="absolute inset-0 bg-tinta/40" onClick={() => setMenuAbierto(false)} />
          <nav aria-label="Más secciones" className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-superficie p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
            {enMenu.map(({ ruta, texto, icono }) => (
              <Link key={ruta} href={ruta} onClick={() => setMenuAbierto(false)} className="flex min-h-13 items-center gap-3 rounded-xl px-3 text-lg active:bg-fondo">
                <Icono trazo={icono} />
                {texto}
              </Link>
            ))}
            <div className="mt-2 border-t border-borde pt-2">
              <p className="px-3 text-sm text-tinta-suave">{perfil.nombreCompleto}</p>
              <button type="button" onClick={cerrarSesion} className="min-h-12 px-3 font-semibold text-critica">
                Cerrar sesión
              </button>
            </div>
          </nav>
        </div>
      )}

      <nav aria-label="Navegación principal" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-borde bg-superficie pb-[env(safe-area-inset-bottom)] lg:hidden">
        {secciones.filter((seccion) => seccion.enBarra).map(({ ruta, texto, icono }) => (
          <Link
            key={ruta}
            href={ruta}
            onClick={() => setMenuAbierto(false)}
            aria-current={estaActiva(ruta) ? "page" : undefined}
            className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs text-tinta-suave aria-[current=page]:font-semibold aria-[current=page]:text-marca"
          >
            {/* La captura es la acción principal: se distingue de las demás. */}
            <span className={ruta === "/captura" ? "rounded-xl bg-marca p-1.5 text-white" : ""}>
              <Icono trazo={icono} />
            </span>
            {texto}
          </Link>
        ))}
        <button
          type="button"
          aria-expanded={menuAbierto}
          onClick={() => setMenuAbierto(!menuAbierto)}
          className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs ${enMenu.some((s) => estaActiva(s.ruta)) ? "font-semibold text-marca" : "text-tinta-suave"}`}
        >
          <Icono trazo={iconos.mas} />
          Más
        </button>
      </nav>
    </>
  );
}
