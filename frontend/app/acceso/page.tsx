"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Boton } from "@/components/interfaz/Boton";
import { Aviso, Campo, clasesControl } from "@/components/interfaz/Elementos";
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
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-marca">Tizo Ops Agent</h1>
        <p className="mt-2 text-tinta-suave">
          Fotografía o describe lo que pasa con una orden y recibe un análisis para decidir.
        </p>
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
      <p className="text-sm text-tinta-suave">Demostración con datos ficticios. No contiene información real de Tizo.</p>
    </main>
  );
}
