import type { ButtonHTMLAttributes } from "react";

type Variante = "principal" | "secundario" | "peligro" | "texto";

const estilos: Record<Variante, string> = {
  principal: "px-6 bg-tinta text-white hover:bg-tinta/85",
  secundario: "px-6 border border-borde bg-superficie text-tinta hover:border-tinta",
  peligro: "px-6 bg-critica text-white hover:bg-critica/90",
  texto: "text-marca underline-offset-4 hover:underline",
};

interface Propiedades extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  ocupado?: boolean;
}

/** Clases de botón, para aplicarlas también a enlaces. */
export function clasesBoton(variante: Variante = "principal"): string {
  return `inline-flex min-h-12 items-center justify-center gap-2 rounded-full text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${estilos[variante]}`;
}

/** Botón de al menos 48 px de alto, cómodo para el pulgar. */
export function Boton({ variante, ocupado, disabled, className = "", children, ...resto }: Propiedades) {
  return (
    <button
      type="button"
      {...resto}
      disabled={disabled || ocupado}
      aria-busy={ocupado}
      className={`${clasesBoton(variante)} ${className}`}
    >
      {ocupado && (
        <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}
