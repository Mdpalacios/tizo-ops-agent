// Conserva lo escrito y lo analizado al cambiar de pantalla. Vive solo en memoria.

import { useCallback, useState } from "react";

const almacen = new Map<string, unknown>();

/** Como useState, pero el valor sobrevive a la navegación. */
export function useBorrador<Valor>(clave: string, inicial: Valor) {
  const [valor, setValor] = useState<Valor>(() => (almacen.has(clave) ? (almacen.get(clave) as Valor) : inicial));
  const guardar = useCallback(
    (nuevo: Valor) => {
      almacen.set(clave, nuevo);
      setValor(nuevo);
    },
    [clave],
  );
  return [valor, guardar] as const;
}

/** Descarta los borradores: al registrar o al cerrar sesión. */
export function olvidarBorradores() {
  almacen.clear();
}
