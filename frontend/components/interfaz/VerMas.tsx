import { Boton } from "./Boton";

/** Amplía una lista recortada. No aparece si ya se mostró todo. */
export function VerMas({ cantidad, limite, alPedir }: { cantidad: number; limite: number; alPedir: (limite: number) => void }) {
  // La API acepta hasta 1000.
  if (cantidad < limite || limite >= 1000) return null;
  return (
    <Boton variante="secundario" onClick={() => alPedir(limite + 100)}>
      Ver más
    </Boton>
  );
}
