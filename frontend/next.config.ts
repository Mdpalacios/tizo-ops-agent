import type { NextConfig } from "next";

// La aplicación es privada y toda su información llega desde el navegador,
// por eso no usa la caché de componentes del servidor.
const origen = (url?: string) => (url ? new URL(url).origin : "");
const supabase = origen(process.env.NEXT_PUBLIC_SUPABASE_URL);

// Solo en producción: el modo desarrollo de Next necesita «eval».
const politica = [
  "default-src 'self'",
  // Next inserta scripts en línea y aquí no se generan «nonce».
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data: ${supabase}`,
  `connect-src 'self' ${origen(process.env.NEXT_PUBLIC_URL_BACKEND)} ${supabase}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const configuracion: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          ...(process.env.NODE_ENV === "production" ? [{ key: "Content-Security-Policy", value: politica }] : []),
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Solo esta aplicación puede pedir la cámara; el micrófono no se usa.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default configuracion;
