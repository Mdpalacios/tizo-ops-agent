// Trazos de los iconos en una cuadrícula de 24 x 24.
const trazos = {
  inicio: "M3 11 12 4l9 7M6 9.5V20h12V9.5",
  ordenes: "M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2",
  camara: "M4 8h3l2-3h6l2 3h3v11H4V8Zm8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  incidencias: "M12 4 3 20h18L12 4Zm0 6v4m0 3v.01",
  decisiones: "M9 12l2.5 2.5L16 10M12 3l8 3v6c0 4.5-3.2 7.7-8 9-4.8-1.3-8-4.5-8-9V6l8-3Z",
  consultas: "M4 5h16v11H9l-5 4V5Z",
  historial: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  mas: "M5 12h.01M12 12h.01M19 12h.01",
  campana: "M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 5h4",
  volver: "M15 5l-7 7 7 7",
  siguiente: "M9 5l7 7-7 7",
  imagen: "M4 5h16v14H4V5Zm0 11 5-5 4 4 3-3 4 4M15 9h.01",
  enviar: "M12 20V5M6 11l6-6 6 6",
  salir: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
  listo: "m5 12 4 4L19 6",
};

export type NombreIcono = keyof typeof trazos;

/** Icono decorativo: el texto que lo acompaña es el que se anuncia. */
export function Icono({ nombre, className = "size-6" }: { nombre: NombreIcono; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={trazos[nombre]} />
    </svg>
  );
}
