"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useSWRConfig } from "swr";
import { Avisos } from "@/components/interfaz/Avisos";
import { Boton } from "@/components/interfaz/Boton";
import { Cargando, Contenido } from "@/components/interfaz/Contenido";
import { Navegacion } from "@/components/interfaz/Navegacion";
import { usePerfil } from "@/lib/servicios/consultas";
import { olvidarBorradores } from "@/lib/utilidades/borrador";
import { obtenerSupabase } from "@/lib/supabase/cliente";

/** Zona con sesión: comprueba el perfil antes de mostrar las secciones. */
function ZonaPrivada({ children }: { children: ReactNode }) {
  const consulta = usePerfil();
  return (
    <>
      {consulta.data && <Navegacion perfil={consulta.data} />}
      <div className="mx-auto max-w-5xl px-4 pt-4 pb-28 lg:ml-60 lg:px-8 lg:pb-12">
        <div className="mb-4 flex items-center justify-between gap-3 lg:justify-end">
          <p className="text-lg font-bold tracking-tight text-marca lg:hidden">Tizo Ops Agent</p>
          {consulta.data && <Avisos />}
        </div>
        <main>
          <Contenido consulta={consulta}>{() => children}</Contenido>
          {consulta.error && !consulta.data && (
            <Boton variante="texto" onClick={() => obtenerSupabase().auth.signOut()}>
              Entrar con otra cuenta
            </Boton>
          )}
        </main>
      </div>
    </>
  );
}

/** Protege todas las secciones: sin sesión lleva a la pantalla de acceso. */
export default function EstructuraOperacion({ children }: { children: ReactNode }) {
  const enrutador = useRouter();
  const { mutate } = useSWRConfig();
  const [haySesion, setHaySesion] = useState(false);

  useEffect(() => {
    const { data } = obtenerSupabase().auth.onAuthStateChange((_evento, sesion) => {
      setHaySesion(Boolean(sesion));
      if (!sesion) {
        // Borra los datos de la persona anterior antes de salir.
        olvidarBorradores();
        mutate(() => true, undefined, { revalidate: false });
        enrutador.replace("/acceso");
      }
    });
    return () => data.subscription.unsubscribe();
  }, [enrutador, mutate]);

  return haySesion ? <ZonaPrivada>{children}</ZonaPrivada> : <Cargando />;
}
