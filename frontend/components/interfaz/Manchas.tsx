/** Formas orgánicas de color sobre negro, inspiradas en la línea gráfica de Tizo. */
export function Manchas({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 240 200" preserveAspectRatio="xMaxYMid slice" className={className}>
      <path className="fill-rosa" d="M52-10c-8 22 6 34 26 32 18-2 24 8 30 22 8 18 30 16 34-4 3-16 14-18 20-30 4-8 2-20 2-20Z" />
      <path className="fill-rojo" d="M182-10c-10 16-14 30-4 42 10 11 6 22 2 34-5 16 8 28 24 22 14-5 20 4 24 16l22 6V-10Z" />
      <path className="fill-turquesa" d="M92 84c14-12 34-8 40 8 5 14 18 14 26 24 11 14 2 32-16 32-14 0-18 10-30 14-18 6-34-8-30-26 2-10-4-14-4-26 0-10 6-19 14-26Z" />
      <path className="fill-naranja" d="M184 112c16-6 30 4 34 18 3 11 14 14 30 14v66h-62c4-16-2-24-10-34-16-20-14-56 8-64Z" />
      <path className="fill-azul" d="M98 178c14-10 30-14 44-8 14 7 18 20 16 40H84c0-14 4-24 14-32Z" />
      <circle className="fill-verde" cx="158" cy="72" r="13" />
    </svg>
  );
}
