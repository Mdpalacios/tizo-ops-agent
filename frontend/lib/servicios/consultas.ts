// Lectura de datos con caché y actualización automática.

import useSWR, { useSWRConfig } from "swr";
import type { Perfil } from "@/types/gestion";
import { ErrorApi, solicitar } from "./api";

/** Lee una ruta de la API. Con ruta nula no hace nada. */
export function useConsulta<Resultado>(ruta: string | null, segundosActualizacion = 0) {
  return useSWR<Resultado, ErrorApi>(ruta, solicitar, {
    refreshInterval: segundosActualizacion * 1000,
    keepPreviousData: true,
    // Repetir una solicitud rechazada por permisos no cambia el resultado.
    shouldRetryOnError: (error) => !(error instanceof ErrorApi) || error.codigoHttp === 0 || error.codigoHttp >= 500,
  });
}

/** Persona que inició sesión. */
export function usePerfil() {
  return useConsulta<Perfil>("/api/perfil");
}

/** Vuelve a leer todo lo que está en pantalla después de un cambio. */
export function useActualizarTodo() {
  const { mutate } = useSWRConfig();
  return () => mutate(() => true);
}
