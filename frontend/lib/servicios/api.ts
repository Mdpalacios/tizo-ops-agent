// Comunicación con la API de FastAPI.

import { obtenerSupabase } from "@/lib/supabase/cliente";

const urlBackend = (process.env.NEXT_PUBLIC_URL_BACKEND ?? "").replace(/\/$/, "");
// Mayor que lo que puede tardar el backend con la IA (dos intentos de 100 s como máximo).
const TIEMPO_MAXIMO_MS = 220_000;

/** Error con un mensaje que se puede mostrar a la persona. */
export class ErrorApi extends Error {
  constructor(
    mensaje: string,
    readonly codigoHttp: number,
  ) {
    super(mensaje);
  }
}

/** Token vigente. Supabase lo renueva solo cuando está por vencer. */
async function obtenerToken(): Promise<string> {
  const { data } = await obtenerSupabase().auth.getSession();
  if (!data.session) throw new ErrorApi("Tu sesión venció. Vuelve a entrar.", 401);
  return data.session.access_token;
}

/** Hace una solicitud autenticada y devuelve el JSON de la respuesta. */
export async function solicitar<Resultado>(ruta: string, opciones: RequestInit = {}): Promise<Resultado> {
  const cabeceras = new Headers(opciones.headers);
  cabeceras.set("Authorization", `Bearer ${await obtenerToken()}`);
  if (typeof opciones.body === "string") cabeceras.set("Content-Type", "application/json");

  let respuesta: Response;
  try {
    respuesta = await fetch(`${urlBackend}${ruta}`, {
      ...opciones,
      headers: cabeceras,
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      // Sin reintento automático: el servidor pudo haber terminado.
      throw new ErrorApi("El servidor tardó demasiado. Revisa el historial antes de intentar de nuevo.", 408);
    }
    throw new ErrorApi("No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.", 0);
  }

  if (respuesta.status === 204) return undefined as Resultado;
  const cuerpo = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    if (respuesta.status === 401) await obtenerSupabase().auth.signOut({ scope: "local" });
    throw new ErrorApi(cuerpo?.mensaje ?? "El servidor no pudo responder. Intenta de nuevo.", respuesta.status);
  }
  return cuerpo as Resultado;
}

/** Envía datos en JSON. */
export function enviar<Resultado>(ruta: string, datos: unknown = {}, metodo: "POST" | "PATCH" = "POST") {
  return solicitar<Resultado>(ruta, { method: metodo, body: JSON.stringify(datos) });
}

/** Convierte cualquier error en un texto para mostrar. */
export function leerMensajeError(error: unknown): string {
  return error instanceof ErrorApi ? error.message : "Ocurrió un error inesperado. Intenta de nuevo.";
}
