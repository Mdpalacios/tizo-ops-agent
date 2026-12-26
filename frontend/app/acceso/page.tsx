"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Boton } from "@/components/interfaz/Boton";
import { Aviso, Campo, clasesControl } from "@/components/interfaz/Elementos";
import { Manchas } from "@/components/interfaz/Manchas";
import { obtenerSupabase } from "@/lib/supabase/cliente";

/** Inicio de sesión con correo y contraseña. */
export default function PaginaAcceso() {
  const enrutador = useRouter();
  const [mensajeError, setMensajeError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    // Quien ya tiene sesión pasa directo al panel.
    obtenerSupabase()
      .auth.getSession()
      .then(({ data }) => {
        if (data.session) enrutador.replace("/inicio");
      });
  }, [enrutador]);

  async function iniciarSesion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    setOcupado(true);
    setMensajeError("");
    const { error } = await obtenerSupabase().auth.signInWithPassword({
      email: String(datos.get("correo")).trim(),
      password: String(datos.get("contrasena")),
    });
    if (error) {
      setMensajeError(
        error.code === "invalid_credentials"
          ? "El correo o la contraseña no son correctos."
          : "No se pudo iniciar sesión. Revisa tu conexión e intenta de nuevo.",
      );
      setOcupado(false);
      return;
    }
    enrutador.replace("/inicio");
  }

  return (
    <main className="grid min-h-dvh content-start lg:grid-cols-2 lg:content-stretch">
      <div className="relative h-56 overflow-hidden bg-tinta lg:h-auto">
        <Manchas className="absolute inset-0 size-full" />
      </div>
      <div className="mx-auto flex w-full max-w-md flex-col justify-center gap-6 px-6 py-8">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Tizo Ops</h1>
          <p className="mt-2 text-lg text-tinta-suave">Encuentra qué orden necesita atención y decide qué hacer.</p>
        </div>
        <form method="post" onSubmit={iniciarSesion} className="space-y-4">
          <Campo etiqueta="Correo">
            <input name="correo" type="email" autoComplete="username" required className={clasesControl} />
          </Campo>
          <Campo etiqueta="Contraseña">
            <input name="contrasena" type="password" autoComplete="current-password" required className={clasesControl} />
          </Campo>
          {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
          <Boton type="submit" ocupado={ocupado} className="w-full">
            Entrar
          </Boton>
        </form>
        <p className="text-sm text-tinta-suave">Proyecto de demostración. No es un producto oficial de Tizo ni contiene información real.</p>
      </div>
    </main>
  );
}
