import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import { RegistroPwa } from "@/components/interfaz/RegistroPwa";
import "./globals.css";

const fuentePrincipal = Onest({ subsets: ["latin"], variable: "--fuente-principal" });

export const metadata: Metadata = {
  title: { default: "Tizo Ops Agent", template: "%s · Tizo Ops Agent" },
  description: "Agente de inteligencia artificial para el analista de Operaciones de Tizo.",
  // Aplicación interna: los buscadores no deben indexarla.
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Tizo Ops", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#0c5a45", viewportFit: "cover" };

/** Estructura común de todas las páginas. */
export default function EstructuraPrincipal({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${fuentePrincipal.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <RegistroPwa />
      </body>
    </html>
  );
}
