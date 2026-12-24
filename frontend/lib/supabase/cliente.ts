// Cliente de Supabase en el navegador.
// Solo se usa para iniciar y cerrar sesión: los datos se piden a FastAPI.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let clienteCompartido: SupabaseClient | null = null;

/** Devuelve el cliente; se crea la primera vez que se necesita. */
export function obtenerSupabase(): SupabaseClient {
  if (!clienteCompartido) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const clave = process.env.NEXT_PUBLIC_SUPABASE_CLAVE_PUBLICA;
    if (!url || !clave) {
      throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_CLAVE_PUBLICA.");
    }
    clienteCompartido = createClient(url, clave);
  }
  return clienteCompartido;
}
