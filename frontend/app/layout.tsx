import type { Metadata, Viewport } from "next";
import { Rubik } from "next/font/google";
import { RegistroPwa } from "@/components/interfaz/RegistroPwa";
import "./globals.css";

const fuentePrincipal = Rubik({ subsets: ["latin"], variable: "--fuente-principal" });

export const metadata: Metadata = {
  title: { default: "Tizo Ops", template: "%s · Tizo Ops" },
  description: "Órdenes, pagos y entregas que necesitan atención, en un solo lugar.",
  // Aplicación interna: los buscadores no deben indexarla.
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Tizo Ops", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#0c0c10", viewportFit: "cover" };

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
