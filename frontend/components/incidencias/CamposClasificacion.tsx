import { Campo, clasesControl } from "@/components/interfaz/Elementos";
import { etiquetasPrioridad, etiquetasTipo, prioridades, tiposIncidencia } from "@/lib/utilidades/etiquetas";
import type { NivelPrioridad, TipoIncidencia } from "@/types/operacion";

interface Propiedades {
  tipo: TipoIncidencia;
  prioridad: NivelPrioridad;
  alCambiarTipo: (tipo: TipoIncidencia) => void;
  alCambiarPrioridad: (prioridad: NivelPrioridad) => void;
}

/** Tipo y prioridad de una incidencia que se va a registrar. */
export function CamposClasificacion({ tipo, prioridad, alCambiarTipo, alCambiarPrioridad }: Propiedades) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta="Tipo de incidencia">
        <select value={tipo} onChange={(e) => alCambiarTipo(e.target.value as TipoIncidencia)} className={clasesControl}>
          {tiposIncidencia.map((valor) => (
            <option key={valor} value={valor}>
              {etiquetasTipo[valor]}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Prioridad">
        <select value={prioridad} onChange={(e) => alCambiarPrioridad(e.target.value as NivelPrioridad)} className={clasesControl}>
          {prioridades.map((valor) => (
            <option key={valor} value={valor}>
              {etiquetasPrioridad[valor]}
            </option>
          ))}
        </select>
      </Campo>
    </div>
  );
}
