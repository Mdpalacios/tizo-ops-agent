import type { ButtonHTMLAttributes } from "react";

type Variante = "principal" | "secundario" | "peligro" | "texto";

const estilos: Record<Variante, string> = {
  principal: "px-5 bg-marca text-white hover:bg-marca-oscura",
  secundario: "px-5 border border-borde bg-superficie text-tinta hover:bg-fondo",
  peligro: "px-5 border border-critica bg-superficie text-critica hover:bg-critica-clara",
  texto: "text-marca underline-offset-4 hover:underline",
};

interface Propiedades extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  ocupado?: boolean;
}

/** Clases de botón, para aplicarlas también a enlaces. */
export function clasesBoton(variante: Variante = "principal"): string {
  return `inline-flex min-h-12 items-center justify-center gap-2 rounded-xl text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${estilos[variante]}`;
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
