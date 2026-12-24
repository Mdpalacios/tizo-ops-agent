// Formato de fechas y montos.

// Nicaragua y Guatemala comparten la misma hora.
const formatoFecha = new Intl.DateTimeFormat("es-NI", {
  timeZone: "America/Managua",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
const formatoRelativo = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
const simbolos: Record<string, string> = { NIO: "C$", GTQ: "Q", USD: "US$" };

/** «22 dic, 5:42 p. m.» */
export function formatearFecha(fecha: string | null): string {
  return fecha ? formatoFecha.format(new Date(fecha)) : "Sin registro";
}

/** «hace 45 minutos» */
export function formatearAntiguedad(fecha: string): string {
  const minutos = Math.round((new Date(fecha).getTime() - Date.now()) / 60_000);
  if (minutos === 0) return "ahora";
  if (Math.abs(minutos) < 60) return formatoRelativo.format(minutos, "minute");
  if (Math.abs(minutos) < 60 * 24) return formatoRelativo.format(Math.round(minutos / 60), "hour");
  return formatoRelativo.format(Math.round(minutos / 1440), "day");
}

/** «C$ 1,250.00» */
export function formatearMonto(monto: string, moneda: string): string {
  const numero = Number(monto).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${simbolos[moneda] ?? moneda} ${numero}`;
}
