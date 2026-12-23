// Reducción de fotografías antes de enviarlas.

const LADO_MAXIMO = 2048;

/**
 * Reduce la fotografía a 2048 px para que suba rápido con datos móviles.
 * Si el navegador no puede leerla, envía la original y el servidor decide.
 */
export async function reducirFotografia(archivo: File): Promise<Blob> {
  try {
    const imagen = await createImageBitmap(archivo, { imageOrientation: "from-image" });
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    lienzo.getContext("2d")?.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    imagen.close();
    return await new Promise((resolver) =>
      lienzo.toBlob((resultado) => resolver(resultado ?? archivo), "image/jpeg", 0.88),
    );
  } catch {
    return archivo;
  }
}
