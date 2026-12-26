import type { MetadataRoute } from "next";

/** Permite instalar la aplicación en el celular. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tizo Ops",
    short_name: "Tizo Ops",
    description: "Órdenes, pagos y entregas que necesitan atención, en un solo lugar.",
    lang: "es",
    start_url: "/inicio",
    display: "standalone",
    background_color: "#f5f5f7",
    theme_color: "#0c0c10",
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Nueva captura", url: "/captura" }],
  };
}
