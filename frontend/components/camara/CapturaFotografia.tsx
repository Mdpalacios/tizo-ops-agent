"use client";

import { useEffect, useMemo, useState } from "react";
import { Boton, clasesBoton } from "@/components/interfaz/Boton";
import { reducirFotografia } from "@/lib/utilidades/imagen";

interface Propiedades {
  fotografia: Blob | null;
  alCambiar: (fotografia: Blob | null) => void;
}

// Pedir estos formatos hace que el iPhone convierta sus fotos HEIC a JPG.
const FORMATOS = "image/jpeg,image/png,image/webp";

/** Toma una fotografía con la cámara trasera o elige una del dispositivo. */
export function CapturaFotografia({ fotografia, alCambiar }: Propiedades) {
  const [preparando, setPreparando] = useState(false);
  const vistaPrevia = useMemo(() => (fotografia ? URL.createObjectURL(fotografia) : null), [fotografia]);
  useEffect(() => () => {
    if (vistaPrevia) URL.revokeObjectURL(vistaPrevia);
  }, [vistaPrevia]);

  async function recibirArchivo(archivo: File | undefined) {
    if (!archivo) return;
    setPreparando(true);
    alCambiar(await reducirFotografia(archivo));
    setPreparando(false);
  }

  if (vistaPrevia) {
    return (
      <div className="space-y-3">
        {/* La imagen es local y temporal: next/image no aporta nada aquí. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={vistaPrevia} alt="Fotografía que vas a enviar" className="max-h-80 w-full rounded-xl bg-fondo object-contain" />
        <Boton variante="secundario" onClick={() => alCambiar(null)} className="w-full">
          Quitar fotografía
        </Boton>
      </div>
    );
  }

  const opciones = [
    { texto: preparando ? "Preparando…" : "Tomar fotografía", conCamara: true, variante: "principal" as const },
    { texto: "Elegir del dispositivo", conCamara: false, variante: "secundario" as const },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {opciones.map(({ texto, conCamara, variante }) => (
        <label key={texto} className={`${clasesBoton(variante)} cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-marca`}>
          {texto}
          <input
            type="file"
            accept={FORMATOS}
            capture={conCamara ? "environment" : undefined}
            disabled={preparando}
            className="sr-only"
            onChange={(evento) => {
              recibirArchivo(evento.target.files?.[0]);
              // Permite volver a elegir el mismo archivo.
              evento.target.value = "";
            }}
          />
        </label>
      ))}
    </div>
  );
}
