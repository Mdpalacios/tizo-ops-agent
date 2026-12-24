import { Aviso } from "@/components/interfaz/Elementos";
import type { Analisis } from "@/types/gestion";

/** Lista con título; no aparece si está vacía. */
function ListaDatos({ titulo, elementos }: { titulo: string; elementos: string[] }) {
  if (elementos.length === 0) return null;
  return (
    <div>
      <h3 className="font-semibold">{titulo}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {elementos.map((elemento) => (
          <li key={elemento}>{elemento}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Análisis de la IA. Separa lo verificado, que viene de los registros, de lo
 * reportado, que nadie ha comprobado.
 */
export function VistaAnalisis({ analisis }: { analisis: Analisis }) {
  const { resultado } = analisis;
  const citados = resultado.informacionVerificada.filter((hecho) => hecho.citado);
  const restantes = resultado.informacionVerificada.filter((hecho) => !hecho.citado);
  return (
    <div className="space-y-5">
      {resultado.advertencias.length > 0 && (
        <Aviso tono="atencion">
          <ul className="space-y-1">
            {resultado.advertencias.map((advertencia) => (
              <li key={advertencia}>{advertencia}</li>
            ))}
          </ul>
        </Aviso>
      )}
      <div>
        <p className="text-lg font-medium text-pretty">{resultado.resumen}</p>
        <p className="mt-2 max-w-prose whitespace-pre-line">{resultado.analisis}</p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-3 rounded-xl bg-marca-clara p-4">
          <ListaDatos titulo="Verificado en los registros" elementos={(citados.length ? citados : restantes).map((h) => h.texto)} />
          {citados.length > 0 && restantes.length > 0 && (
            <details>
              <summary className="cursor-pointer py-1 font-medium text-marca">Ver los demás datos consultados</summary>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {restantes.map((hecho) => (
                  <li key={hecho.id}>{hecho.texto}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
        <div className="space-y-3 rounded-xl border border-dashed border-tinta-suave/50 p-4">
          <ListaDatos titulo="Reportado, sin verificar" elementos={resultado.informacionReportada.length ? resultado.informacionReportada : ["Nadie reportó información adicional."]} />
        </div>
      </div>

      <ListaDatos titulo="Contradicciones" elementos={resultado.contradicciones} />
      <ListaDatos titulo="Información que falta" elementos={resultado.informacionFaltante} />
      <div>
        <h3 className="font-semibold">Por qué</h3>
        <p className="mt-1 max-w-prose">{resultado.justificacion}</p>
      </div>
      <p className="text-sm text-tinta-suave">
        Confianza estimada por la IA: {Math.round(resultado.nivelConfianza * 100)} %. Modelo {analisis.modeloUtilizado}.
      </p>
    </div>
  );
}
