import type { MetadataRoute } from "next";

/** Permite instalar la aplicación en el celular. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tizo Ops Agent",
    short_name: "Tizo Ops",
    description: "Agente de IA para Operaciones de Tizo",
    lang: "es",
    start_url: "/inicio",
    display: "standalone",
    background_color: "#f3f5f2",
    theme_color: "#0c5a45",
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Nueva captura", url: "/captura" }],
  };
}
